// Reading and editing CHANGELOG.md, kept apart from the release script so it
// can be tested.

const lf = (s) => s.replace(/\r\n/g, "\n");
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The text under "## <name>", or null when there's no such section. */
export function section(changelog, name) {
  const m = new RegExp(`^## ${escape(name)}(?: \\([^)\\n]*\\))?[ \\t]*$`, "m").exec(lf(changelog));
  if (!m) return null;
  const rest = lf(changelog).slice(m.index + m[0].length);
  const end = rest.search(/^## /m);
  return (end < 0 ? rest : rest.slice(0, end)).trim();
}

/** Turns "Next" into a dated version section and starts an empty "Next" above it. */
export function cutRelease(changelog, version, date) {
  return lf(changelog).replace(/^## Next[ \t]*$/m, () => `## Next\n\n## ${version} (${date})`);
}

/** "1.2.3" or "1.2.3-dev.1" as comparable parts, or null when it isn't a version. */
export function parseVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)(-[0-9a-z]+(?:\.[0-9a-z]+)*)?$/i.exec(v ?? "");
  return m ? { nums: m.slice(1, 4).map(Number), test: !!m[4] } : null;
}

/** Whether version `a` is a later release than `b`. A test build comes before its release. */
export function isNewer(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  for (let i = 0; i < 3; i++) if (x.nums[i] !== y.nums[i]) return x.nums[i] > y.nums[i];
  return y.test && !x.test;
}
