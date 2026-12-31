<div align="center">
  <img src="build/icon.png" width="96" alt="Cinnamon logo" />

# Cinnamon

**A companion app for Apple Music and Spotify on Windows.** Live synced
lyrics, Last.fm scrobbling, fullscreen visualizers, Discord status and more,
alongside the music app you already use.

[Download](https://github.com/xigbotic/cinnamon/releases/latest) · [Report a bug](https://github.com/xigbotic/cinnamon/issues)

</div>

> **Beta.** Cinnamon is new, so expect rough edges. If something breaks, open
> Settings → Developer → **Copy diagnostics** and paste it into your
> [bug report](https://github.com/xigbotic/cinnamon/issues).

## Features

**Now playing**

- Works with Apple Music and the Spotify desktop app, following whichever one
  is playing (or pin it to one in Settings → Music Source)
- Cover art, progress and playback controls for whatever's playing
- Mini player that stays on top of other windows
- Taskbar thumbnail buttons (previous / play-pause / next)
- Sleep timer: pause after 15–60 minutes or at the end of the track

**Lyrics**

- Synced lyrics from [LRCLIB](https://lrclib.net), plus the community
  [Juice WRLD API](https://juicewrldapi.com) for unreleased Juice WRLD tracks
- Optional word-by-word highlight (estimated from line timing unless the lyrics
  include word timings)
- Floating lyrics: a see-through strip that sits over fullscreen games and video
- Share cards: turn a few lines into a square or story-sized image

**Last.fm**

- Scrobbling with the standard rules (half the track or 4 minutes, 30 s minimum)
- Love tracks and see your play count for the current song
- Stats page: top artists, albums and tracks, a 30-day chart, your streak, and
  what you played on this day last year

**Fullscreen and visualizers**

- Immersive fullscreen with lyrics, or a visualizer-only mode
- Fullscreen on whichever monitor you choose, or all of them, with the player still usable
- 38 visualizers, from spectrum bars to GPU scenes such as PlayStation-style menus,
  northern lights and thunderstorms, with quality settings
- Star your favourite visualizers and cycle through just those, or all of them
- A *Reduce flashing* switch for the visualizers (see below)
- Colours taken from the album art, reacting to your system audio (including
  VoiceMeeter / virtual mixer outputs)

**Everything else**

- Discord Rich Presence with customizable text
- Themes, including one that follows the album art, and a theme editor
- Global shortcuts, optional now-playing notifications, and auto-updates

## Install

1. Download `Cinnamon-Setup-<version>.exe` from the latest release on
   [GitHub](https://github.com/xigbotic/cinnamon/releases/latest).
2. Run it. The installer isn't code-signed yet, so Windows SmartScreen may warn
   you. Choose **More info → Run anyway**.
3. Open Apple Music or Spotify and play something. The first launch walks you through
   connecting Last.fm, picking a theme and setting up audio for the visualizers.

**Requirements:** Windows 10 or 11, and the
[Apple Music app](https://apps.microsoft.com/detail/9pfhdd62mxs1) or the
[Spotify desktop app](https://www.spotify.com/download/windows/). iTunes also
works. Spotify in a web browser isn't supported.

### Using Spotify

Two things are off by default for Spotify, because Spotify already does them:

- **Scrobbling.** Most people connect Last.fm inside Spotify, and then every
  play would count twice. If you haven't, turn on Settings → Music Source →
  *Scrobble Spotify plays to Last.fm*.
- **Discord status.** Discord shows Spotify listening on its own. Turn on
  Settings → Discord → *Also show Spotify listening* to use Cinnamon's instead.

Search always uses the Apple Music catalog and opens results in Apple Music.

## Flashing lights

Many visualizers pulse or flash with the beat, which may affect people with
photosensitive epilepsy. Kaleidoscope, Hive, Northern Lights and Lasers are among
the strongest. Settings → Fullscreen Visualizer → *Reduce flashing* softens all of
them, but can't promise a flash-free picture.

## Shortcuts

These work from any app. Turn them off in Settings → Keyboard Shortcuts.

| Shortcut | Action |
| --- | --- |
| `Ctrl` `Alt` `Space` | Play / pause |
| `Ctrl` `Alt` `→` / `←` | Next / previous track |
| `Ctrl` `Alt` `L` | Love / unlove on Last.fm |
| `Ctrl` `Alt` `O` | Floating lyrics |
| `Ctrl` `Alt` `M` | Mini player |
| `Ctrl` `Alt` `C` | Show Cinnamon |

In fullscreen: `←` / `→` change visualizer, `F` stars it, `L` toggles lyrics, `K`
toggles word-by-word highlighting, `V` switches to visualizer-only, `M` moves to
the next monitor, `T` moves the title and lyrics when it's on all of them, and `Esc` exits.

## Privacy

Cinnamon has no servers and no analytics. It talks to:

| Service | What it sends | Why |
| --- | --- | --- |
| Windows media session | Nothing (reads locally) | Knowing what Apple Music or Spotify is playing |
| [Last.fm](https://www.last.fm/api) | Tracks you play (when connected) | Scrobbling, loves, play counts, stats |
| [LRCLIB](https://lrclib.net) | Track title, artist, album, length | Lyrics |
| [Juice WRLD API](https://juicewrldapi.com) | Track title (Juice WRLD only) | Lyrics and covers for unreleased songs |
| [iTunes Search API](https://performance-partners.apple.com/search-api) | Search terms, track title | Search, missing cover art, song links |
| Discord (local app) | Current track (when enabled) | Rich Presence |
| GitHub Releases | App version | Update checks |

Audio for the visualizers is analysed on your PC and never leaves it. Settings,
including your Last.fm session, are stored in `%APPDATA%\cinnamon`.

## Building from source

**You'll need:** Windows, [Node.js](https://nodejs.org) 20+, and
[Python](https://www.python.org) 3.10+ (for the small helper that reads
Windows' now-playing session).

```bash
git clone https://github.com/xigbotic/cinnamon.git
cd cinnamon
npm install
npm run sidecar:setup      # installs the Python helper's dependencies
```

Scrobbling needs a Last.fm API account. Create one at
[last.fm/api/account/create](https://www.last.fm/api/account/create), then copy
`.env.example` to `.env` and fill in the key and secret.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app with hot reload |
| `npm run typecheck` | Type-checks the main and renderer code |
| `npm test` | Runs the automatic tests |
| `npm run sidecar:build` | Builds the helper into a standalone `.exe` (needed before packaging) |
| `npm run dist` | Builds the installer into `release/` |
| `npm run prepare-release 0.2.1` | Gets a release ready to publish (see below) |
| `npm run release` | Builds and publishes a GitHub release straight away, without the checks below (needs a `GH_TOKEN` env var) |

In development the helper runs straight from `sidecar/smtc_helper.py` using the
Python on your `PATH`, or the one set as `CINNAMON_PYTHON` in `.env`. Once
you've run `sidecar:build`, the compiled `.exe` is used instead.

### Releasing an update

1. As you make changes, add a line for each under **Next** in
   [CHANGELOG.md](CHANGELOG.md).
2. Run `npm run prepare-release 0.2.1` with the new version (needs Node.js 22+).
   It runs the typecheck and tests, rebuilds the helper if its code changed, sets
   the version, builds the installer and checks that the packaged app starts. If
   anything fails, the version and changelog go back to how they were.
3. Try the installer from `release/v0.2.1/`, then commit and push.
4. Draft a GitHub release with the tag `v0.2.1` and the text of `RELEASE_NOTES.md`,
   attach the other three files from that folder, and publish it.

Installed copies download the new version in the background and offer a restart.
Use `0.2.x` for fixes and `0.x.0` for new features. A version like `0.2.1-dev.1`
makes a test build to send to people, and leaves the version and changelog alone.

### Project layout

```
src/main/       Electron main process: playback, scrobbling, lyrics, Discord, tray, updates
src/preload/    The bridge that exposes the app's API to the UI
src/renderer/   The UI: main window, mini player, floating lyrics, visualizers (src/viz/)
shared/         Types shared by all of the above
sidecar/        Python helper that reads Windows' media session
scripts/        Release and packaging scripts
tests/          Automatic tests
```

## Credits

Lyrics from [LRCLIB](https://lrclib.net) and the
[Juice WRLD API](https://juicewrldapi.com). Catalog data and artwork from the
[iTunes Search API](https://performance-partners.apple.com/search-api). Built
with [Electron](https://www.electronjs.org),
[electron-vite](https://electron-vite.org) and
[@xhayper/discord-rpc](https://github.com/xhayper/discord-rpc).

Some of the visualizers also appear in
[Unreleased](https://github.com/Juice-WRLD-API/Unreleased), which I made them for
first.

Cinnamon isn't affiliated with or endorsed by Apple, Spotify, Last.fm or
Discord. Apple Music is a trademark of Apple Inc. Spotify is a trademark of
Spotify AB.

The PlayStation-style visualizers are fan-made tributes that use no Sony code,
images or sounds. PlayStation, PS2, PS3, PS4, PS5 and XMB are trademarks of Sony
Interactive Entertainment, and all rights in the original designs belong to
Sony, which hasn't endorsed or approved this project.

## License

[MIT](LICENSE) © 2026 Xigbotic
