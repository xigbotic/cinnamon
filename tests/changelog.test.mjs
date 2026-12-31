import assert from "node:assert/strict";
import { test } from "node:test";
import { cutRelease, isNewer, parseVersion, section } from "../scripts/changelog.mjs";

const LOG = "# Changelog\n\n## Next\n\n- Fixed $& a thing\n\n### Lyrics\n\n- Better\n\n## 0.2.0 (2026-12-24)\n\nOld\n";

test("reads one section, sub-headings included", () => {
  assert.equal(section(LOG, "Next"), "- Fixed $& a thing\n\n### Lyrics\n\n- Better");
  assert.equal(section(LOG, "0.2.0"), "Old");
  assert.equal(section(LOG, "0.2"), null);
  assert.equal(section(LOG.replace(/\n/g, "\r\n"), "0.2.0"), "Old");
});

test("moves Next under the new version", () => {
  const cut = cutRelease(LOG, "0.2.1", "2027-01-02");
  assert.equal(section(cut, "Next"), "");
  assert.equal(section(cut, "0.2.1"), section(LOG, "Next"));
  assert.equal(section(cut, "0.2.0"), "Old");
});

test("orders versions", () => {
  assert.ok(isNewer("0.2.10", "0.2.9"));
  assert.ok(isNewer("0.2.1", "0.2.1-dev.1"));
  assert.ok(!isNewer("0.2.0", "0.2.0"));
  assert.ok(!isNewer("0.2.0-dev.1", "0.2.0"));
  assert.equal(parseVersion("0.2.1 && echo hi"), null);
});
