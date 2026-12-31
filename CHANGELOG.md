# Changelog

Add a line under **Next** whenever something changes that people would notice.
`npm run prepare-release <version>` turns that section into the release notes.

## Next

## 0.3.0 (2026-12-31)

- Fullscreen on any monitor, or all of them. Pick one in Settings → Fullscreen Layout, or press M in
  fullscreen. The player stays usable when fullscreen is on another monitor.
- With fullscreen on every monitor, the title and lyrics show on just one. Press T to move them.
- Visualizers react to the beat sooner, and catch the same beats at any frame rate.
- Visualizers no longer pulse to music without drums.
- Lyrics with Apple Music no longer run late at the start of a song or after resuming.
- Word-by-word highlighting follows syllables and the song's own pace, and starts each line on time.
- Album covers no longer go missing now and then on radio and in playlists, or show the last song's.

## 0.2.0 (2026-12-24)

Cinnamon now works with Spotify as well as Apple Music, and has more than twice as many visualizers.

> **Flashing lights:** many visualizers pulse or flash with the beat, which may affect people with photosensitive epilepsy. Settings → Fullscreen Visualizer → **Reduce flashing** softens this, but can't promise a flash-free picture.

### Spotify

- Works with the Spotify desktop app: now playing, controls, lyrics, visualizers and Discord status.
- Follows whichever app is playing, or pin it to one in Settings → Music Source.
- Scrobbling and Discord status are off by default for Spotify, because Spotify can already do both. Turn them on in Settings → Music Source and Settings → Discord.
- Search still uses the Apple Music catalog. Spotify in a web browser isn't supported.

### Visualizers

- **23 new visualizers, 38 in total:**
  - **PlayStation style:** PS2 Startup, PS3 XMB Wave, PS4 Waves, PS5 Welcome
  - **Abstract:** Corona, Ripples, Ferrofluid, Kaleidoscope, Hive, Lasers, Vinyl, Digital Rain, Sonar
  - **Nature & space:** Northern Lights, Deep Sea, Rain, Lightning, Storm, Embers, Fireworks, Warp, Black Hole
  - **Spectrum:** Ridgelines
- The PlayStation-style scenes are painted with the colours of the album cover.
- **Favourites:** star the ones you like in Settings, or press `F` in fullscreen. A dropdown in the fullscreen toolbar switches the arrows and auto-switch between your favourites and all of them.
- **Reduce flashing:** a new switch that softens beat flashes in every visualizer.
- The shading behind text in fullscreen is softer and fades in, instead of showing as a dark box.

### Lyrics

- Click a synced lyric line to jump to that part of the song, when the player allows it.
- Lyrics with broken timing are skipped instead of racing through the song.
- Better matches for titles like "Song - 2011 Remaster".

## 0.1.0 (2026-09-27)

First release.
