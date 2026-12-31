"""The helper's choice between Apple Music and Spotify."""
import sys
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "sidecar"))

from smtc_helper import choose_session, source_of  # noqa: E402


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


if __name__ == "__main__":
    unittest.main()
