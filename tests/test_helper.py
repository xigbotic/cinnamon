"""The helper's choice between Apple Music and Spotify."""
import asyncio
import base64
import sys
import unittest
from unittest import mock
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "sidecar"))

import smtc_helper  # noqa: E402
from smtc_helper import SmtcBridge, choose_session, source_of  # noqa: E402


def choose(apple=None, spotify=None, pref="auto", last=None, current=None):
    """Which player gets followed. True = playing, False = paused, None = closed."""
    players = [(s, s, p) for s, p in (("apple", apple), ("spotify", spotify)) if p is not None]
    return choose_session(players, pref, last, current)[0]


class SourceOf(unittest.TestCase):
    def test_known_players(self):
        self.assertEqual(source_of("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App"), "apple")
        self.assertEqual(source_of("Spotify.exe"), "spotify")
        self.assertEqual(source_of("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"), "spotify")

    def test_ignores_everything_else(self):
        self.assertIsNone(source_of("chrome.exe"))
        self.assertIsNone(source_of(None))


class ChooseSession(unittest.TestCase):
    def test_follows_whichever_is_playing(self):
        self.assertEqual(choose(apple=False, spotify=True, last="apple"), "spotify")
        self.assertEqual(choose(apple=True, spotify=False, last="spotify"), "apple")

    def test_stays_put_when_both_play_or_both_pause(self):
        for state in (True, False):
            self.assertEqual(choose(state, state, last="spotify", current="apple"), "spotify")

    def test_first_run_uses_windows_choice_then_apple(self):
        self.assertEqual(choose(False, False, current="spotify"), "spotify")
        self.assertEqual(choose(False, False), "apple")

    def test_pinned_player_is_the_only_one_followed(self):
        self.assertEqual(choose(apple=False, spotify=True, pref="apple"), "apple")
        self.assertIsNone(choose(spotify=True, pref="apple"))

    def test_nothing_open(self):
        self.assertIsNone(choose())


def covers_sent(polls, radio=False):
    """Covers sent for a run of polls, each (title, artist, album, cover). None = no cover yet."""
    sent = []

    async def read(cover):
        if cover == "error":
            raise OSError("busy")
        return cover.encode(), "image/png" if cover == "note" else "image/jpeg"

    async def run():
        bridge = SmtcBridge()
        for title, artist, album, cover in polls:
            key = (title, artist, album)
            if key != bridge.current_track:
                bridge.current_track = key
                bridge.cover_sent = False
                bridge.cover_polls = bridge.cover_errors = 0
            await bridge.send_cover(cover, title, (artist, album), radio)

    def emit(event):
        if event["type"] == "artwork":
            sent.append((event["track"], base64.b64decode(event["dataB64"]).decode()))

    with mock.patch.object(smtc_helper, "read_cover", read), mock.patch.object(smtc_helper, "emit", emit):
        asyncio.run(run())
    return sent


class Covers(unittest.TestCase):
    A = ("A", "x", "one")
    B = ("B", "y", "two")

    def test_sends_each_cover_once(self):
        self.assertEqual(covers_sent([(*self.A, "a")] * 30), [("A", "a")])

    def test_waits_for_a_late_cover(self):
        self.assertEqual(covers_sent([(*self.A, None)] * 40 + [(*self.A, "a")] * 3), [("A", "a")])

    def test_keeps_trying_after_errors(self):
        self.assertEqual(covers_sent([(*self.A, "error")] * 20 + [(*self.A, "a")]), [("A", "a")])

    def test_does_not_show_the_last_songs_cover(self):
        polls = [(*self.A, "a")] * 3 + [(*self.B, "a")] * 2 + [(*self.B, "b")] * 3
        self.assertEqual(covers_sent(polls), [("A", "a"), ("B", "b")])

    def test_replaces_a_wrong_cover_that_lasted_longer(self):
        polls = [(*self.A, "a")] * 3 + [(*self.B, "a")] * 5 + [(*self.B, "b")] * 3
        self.assertEqual(covers_sent(polls)[-1], ("B", "b"))

    def test_same_album_is_sent_straight_away(self):
        polls = [(*self.A, "a"), ("A2", "x", "one", "a")]
        self.assertEqual(covers_sent(polls), [("A", "a"), ("A2", "a")])

    def test_radio_skips_the_station_logo_and_placeholder(self):
        # What Apple Music gave at each song change, at whichever moments the polls land.
        for start in (["logo", "note"], ["note", "note"], ["note"], ["logo"]):
            polls = [(*self.B, c) for c in start + ["b"] * 12]
            self.assertEqual(covers_sent(polls, radio=True), [("B", "b")], start)

    def test_radio_shows_a_logo_that_stays(self):
        self.assertEqual(covers_sent([(*self.B, "logo")] * 12, radio=True), [("B", "logo")])

    def test_never_sends_the_placeholder(self):
        self.assertEqual(covers_sent([(*self.A, "note")] * 12), [])

    def test_same_title_by_another_artist(self):
        polls = [(*self.A, "a"), ("A", "z", "three", "b")]
        self.assertEqual(covers_sent(polls), [("A", "a"), ("A", "b")])


if __name__ == "__main__":
    unittest.main()
