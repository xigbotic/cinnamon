"""
Cinnamon SMTC sidecar.

Headless bridge between the Windows System Media Transport Controls (SMTC) and
the Electron main process. Speaks newline-delimited JSON over stdio:

  stdout  ->  one JSON object per line (state / artwork / log events)
  stdin   <-  one JSON command per line (transport controls)

This reuses the playback-tracking logic proven out in the Python scrobbler:
real playback_status (not position deltas), radio handling (duration == 0),
and artwork delivered as an immutable snapshot rather than a shared stream.
"""

import asyncio
import base64
import json
import os
import sys
import threading
from datetime import datetime, timezone

from winsdk.windows.storage.streams import Buffer, DataReader
from winsdk.windows.media.control import (
    GlobalSystemMediaTransportControlsSessionManager as SessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
)


def emit(obj):
    """Write one JSON line to stdout and flush immediately."""
    try:
        sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
        sys.stdout.flush()
    except (OSError, ValueError):
        # The parent (Electron) closed the pipe on quit; exit quietly without
        # letting the exception bubble into a PyInstaller crash dialog.
        os._exit(0)


def log(msg):
    emit({"type": "log", "message": str(msg)})


def source_of(app_id):
    """Which supported player a session belongs to, or None to ignore it."""
    a = (app_id or "").lower()
    if "applemusic" in a or "itunes" in a:
        return "apple"
    if "spotify" in a:  # desktop (Spotify.exe) and Microsoft Store builds
        return "spotify"
    return None


def choose_session(candidates, pref, last_source, current_source):
    """
    Pick which player to follow.

    candidates: list of (source, session, is_playing)
    pref: "auto" | "apple" | "spotify"
    last_source: the source followed last time (sticky, so we don't flip)
    current_source: the source Windows considers current, if supported

    A fixed preference only ever follows that player. "auto" follows whatever
    is playing; if both or neither are, it stays on the last one, then falls
    back to Windows' own idea of the current session, then Apple Music.
    """
    if pref in ("apple", "spotify"):
        for src, sess, _ in candidates:
            if src == pref:
                return src, sess
        return None, None
    if not candidates:
        return None, None
    playing = [c for c in candidates if c[2]]
    pool = playing if len(playing) == 1 else (playing or candidates)
    for wanted in (last_source, current_source, "apple", "spotify"):
        for src, sess, _ in pool:
            if src == wanted:
                return src, sess
    src, sess, _ = pool[0]
    return src, sess


async def read_cover(thumbnail):
    """The cover's bytes (empty if it isn't ready) and content type."""
    stream = await thumbnail.open_read_async()
    try:
        size = stream.size
        if size == 0:
            return b"", ""
        buf = Buffer(size)
        await stream.read_async(buf, size, 0)
        if buf.length < size:
            return b"", ""  # still being written
        data = bytearray(size)
        with DataReader.from_buffer(buf) as reader:
            reader.read_bytes(data)
        return bytes(data), stream.content_type
    finally:
        stream.close()


def is_placeholder(data, content_type):
    """
    Apple Music's grey music note, given while it loads the real cover: a 3 KB
    PNG, where real covers are far bigger. Skipping it lets the app look one up.
    """
    return content_type.startswith("image/png") and len(data) < 8000


# After a track starts, its cover is read again on this many polls, since the
# player can swap in the real one late.
COVER_CHECKS = 10
# How many of those a doubtful cover is held back for: one identical to the last
# track's, or any on radio, where a new song starts with the station's logo.
COVER_HOLD = 2


class SmtcBridge:
    def __init__(self):
        self.manager = None
        self.current_track = None      # (title, artist, album) as the player gives them
        self.cover = None              # the cover last sent, as bytes
        self.cover_sent = False        # sent one for the current track
        self.cover_polls = 0           # polls since the track started
        self.cover_errors = 0
        self.cover_album = None
        self.is_playing = False
        self.session = None            # the followed session (for commands)
        self.source = None             # "apple" | "spotify"
        self.pref = "auto"             # set by the app over stdin

    async def get_session(self):
        if not self.manager:
            self.manager = await SessionManager.request_async()
        candidates = []
        for s in self.manager.get_sessions():
            try:
                src = source_of(s.source_app_user_model_id)
            except Exception:
                continue
            if not src:
                continue
            try:
                playing = s.get_playback_info().playback_status == PlaybackStatus.PLAYING
            except Exception:
                playing = False
            candidates.append((src, s, playing))
        try:
            cur = self.manager.get_current_session()
            current_source = source_of(cur.source_app_user_model_id) if cur else None
        except Exception:
            current_source = None
        src, session = choose_session(candidates, self.pref, self.source, current_source)
        if src != self.source and src is not None:
            log(f"following {src}")
            # A different player is a different "now playing"; resend artwork.
            self.current_track = None
        self.source = src
        return session

    async def poll(self):
        session = await self.get_session()
        self.session = session

        if not session:
            if self.is_playing or self.current_track is not None:
                self.is_playing = False
                self.current_track = None
                emit({"type": "state", "playing": False, "track": None})
            return

        timeline = session.get_timeline_properties()
        duration = timeline.end_time.total_seconds()
        position = timeline.position.total_seconds()
        # Apple Music rounds down to the whole second, so the song is really up
        # to a second further on. Spotify reports the exact position.
        whole = abs(position - round(position)) < 0.0005
        position_step = 1.0 if whole and self.source == "apple" else 0.0

        try:
            info = session.get_playback_info()
            is_playing = info.playback_status == PlaybackStatus.PLAYING
            can_seek = bool(info.controls.is_playback_position_enabled)
        except Exception:
            is_playing = self.is_playing
            can_seek = False

        # SMTC's position is a snapshot frozen at last_updated_time, so a playing
        # track's real position has advanced by (now - last_updated). Correcting
        # this removes the several-second lag that threw lyrics out of sync.
        now = datetime.now(timezone.utc)
        if is_playing:
            try:
                last_updated = timeline.last_updated_time
                drift = (now - last_updated).total_seconds()
                if 0 <= drift < 30:
                    position += drift
                    if duration > 0:
                        position = min(position, duration)
            except Exception:
                pass

        props = await session.try_get_media_properties_async()
        if not (props and props.title):
            return

        title = props.title
        raw_artist = props.artist or "Unknown Artist"
        album = props.album_title or ""

        # Apple Music packs "Artist <em dash> Album" into the artist field on
        # some sources. Only split for Apple Music: on Spotify " - " can be part
        # of a real artist name.
        artist = raw_artist
        if self.source == "apple":
            for sep in (" \u2014 ", " - "):
                if sep in raw_artist:
                    left, right = raw_artist.split(sep, 1)
                    artist = left.strip()
                    if not album:
                        album = right.strip()
                    break

        # Not the title alone: radio and playlists can follow one song with
        # another of the same name.
        key = (title, raw_artist, props.album_title or "")
        if key != self.current_track:
            self.current_track = key
            self.cover_sent = False
            self.cover_polls = 0
            self.cover_errors = 0

        emit({
            "type": "state",
            "playing": is_playing,
            "track": title,
            "artist": artist,
            "album": album,
            "duration": duration,
            "position": position,
            "at": now.timestamp() * 1000,
            "positionStep": position_step,
            "source": self.source,
            "canSeek": can_seek,
        })
        self.is_playing = is_playing

        # Radio has no length. The first song needn't wait: its cover has settled.
        radio = duration <= 0 and self.source == "apple" and self.cover is not None
        await self.send_cover(props.thumbnail, title, (artist, album), radio)

    async def send_cover(self, thumbnail, title, album, radio=False):
        """
        Send the track's cover once the player has it.

        The title changes first. For a second or two after it there can be no
        cover, the last song's, the station's logo or a placeholder. So this
        keeps trying until there's a real one, then checks a little longer for a
        replacement.
        """
        self.cover_polls += 1
        if self.cover_sent and self.cover_polls > COVER_CHECKS:
            return
        if not thumbnail:
            return
        try:
            data, content_type = await read_cover(thumbnail)
        except Exception as e:
            self.cover_errors += 1
            if self.cover_errors <= 3:  # it keeps trying, but needn't fill the log
                log(f"artwork fetch error (attempt {self.cover_errors}): {e}")
            return
        if not data or is_placeholder(data, content_type):
            return
        same = data == self.cover
        if same and self.cover_sent:
            return
        doubtful = radio or (same and album != self.cover_album)
        if doubtful and not self.cover_sent and self.cover_polls <= COVER_HOLD:
            return  # probably about to be replaced
        emit({
            "type": "artwork",
            "track": title,
            "dataB64": base64.b64encode(data).decode("ascii"),
            "contentType": content_type,
        })
        self.cover = data
        self.cover_album = album
        self.cover_sent = True

    async def command(self, cmd):
        """Execute a transport command against the followed session."""
        action = cmd.get("cmd")
        if action == "source":
            value = cmd.get("source")
            if value in ("auto", "apple", "spotify"):
                self.pref = value
                log(f"source preference: {value}")
            return
        if not self.session:
            return
        try:
            if action == "playpause":
                await self.session.try_toggle_play_pause_async()
            elif action == "play":
                await self.session.try_play_async()
            elif action == "pause":
                await self.session.try_pause_async()
            elif action == "next":
                await self.session.try_skip_next_async()
            elif action == "prev":
                await self.session.try_skip_previous_async()
            elif action == "seek":
                # SMTC wants 100-ns ticks.
                seconds = max(0.0, float(cmd.get("position", 0)))
                ok = await self.session.try_change_playback_position_async(int(seconds * 1e7))
                if not ok:
                    log(f"player refused seek to {seconds:.1f}s")
        except Exception as e:
            log(f"command error ({cmd}): {e}")


def stdin_reader(queue: "asyncio.Queue", loop):
    """Blocking stdin read on its own thread; hands commands to the async loop."""
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            cmd = json.loads(line)
        except Exception:
            continue
        asyncio.run_coroutine_threadsafe(queue.put(cmd), loop)


async def main():
    sys.stdout.reconfigure(encoding="utf-8")
    bridge = SmtcBridge()
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()

    threading.Thread(target=stdin_reader, args=(queue, loop), daemon=True).start()
    emit({"type": "ready"})

    while True:
        try:
            await bridge.poll()
        except Exception as e:
            log(f"poll error: {e}")

        # Drain any pending transport commands.
        while not queue.empty():
            await bridge.command(queue.get_nowait())

        await asyncio.sleep(1.0 if bridge.is_playing else 3.0)


if __name__ == "__main__":
    asyncio.run(main())
