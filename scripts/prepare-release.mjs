// npm run prepare-release <version>
//
// Gets a release ready in release/v<version>/ and stops there: committing and
// publishing are left to you. If anything fails, the version and changelog are
// put back as they were. A test version such as 0.2.1-dev.1 builds an installer
// for testers and never changes the version or changelog.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { cutRelease, isNewer, parseVersion, section } from "./changelog.mjs";
import { checkPackaged } from "./check-packaged.mjs";

process.chdir(resolve(import.meta.dirname, ".."));

const EDITED = ["package.json", "package-lock.json", "CHANGELOG.md"];
const HELPER = "resources/sidecar/smtc_helper.exe";
const HELPER_STAMP = "build/pyinstaller/source.sha256";
const read = (p) => readFileSync(p, "utf-8");
const fail = (why) => {
  throw new Error(why);
};

/** Runs a command, showing its output only when it fails. */
function run(command, what) {
  return new Promise((done, reject) => {
    const started = Date.now();
    let out = "";
    const p = spawn(command, { shell: true });
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("error", reject);
    p.on("close", (code) => {
      if (code) return reject(new Error(`${what} failed:\n\n${out.trim().split("\n").slice(-40).join("\n")}`));
      console.log(`  ok  ${what} (${Math.round((Date.now() - started) / 1000)}s)`);
      done();
    });
  });
}

const helperHash = () =>
  createHash("sha256")
    .update(read("sidecar/smtc_helper.py").replace(/\r\n/g, "\n"))
    .update(read("sidecar/requirements.txt").replace(/\r\n/g, "\n"))
    .digest("hex");

/** Rebuilds the music helper when its source isn't what the exe was built from. */
async function buildHelper() {
  const hash = helperHash();
  if (existsSync(HELPER) && existsSync(HELPER_STAMP) && read(HELPER_STAMP).trim() === hash) {
    console.log("  ok  Music helper is up to date");
    return;
  }
  // Built to one side: a running dev copy of Cinnamon keeps the real one locked.
  await run("npm run sidecar:build -- --distpath build/pyinstaller/dist", "Music helper rebuild");
  mkdirSync("resources/sidecar", { recursive: true });
  try {
    copyFileSync("build/pyinstaller/dist/smtc_helper.exe", HELPER);
  } catch {
    fail("Couldn't replace the music helper. Quit any copy of Cinnamon started with `npm run dev`, then try again.");
  }
  writeFileSync(HELPER_STAMP, hash);
}

/** Problems worth catching before a build that takes a minute. */
function checkInputs(version) {
  const wanted = parseVersion(version);
  if (!wanted) fail("Give a version, for example: npm run prepare-release 0.2.1");
  if (typeof WebSocket === "undefined") fail("This needs Node.js 22 or newer.");

  const remote = spawnSync("git", ["ls-remote", "--tags", "origin"], { encoding: "utf-8", timeout: 20000 });
  if (remote.status !== 0) fail("Couldn't reach GitHub to check which versions are already out.");
  const local = spawnSync("git", ["tag"], { encoding: "utf-8" }).stdout;
  const tags = `${remote.stdout}\n${local}`.match(/(?<=^|\/)v\d+\.\d+\.\d+[^\s^]*/gm) ?? [];
  for (const tag of tags) {
    const old = tag.slice(1);
    if (parseVersion(old)?.test === false && !isNewer(version, old)) fail(`v${old} is already out, so ${version} needs to be higher.`);
  }

  const env = existsSync(".env") ? read(".env") : "";
  for (const key of ["LASTFM_API_KEY", "LASTFM_API_SECRET"]) {
    if (!new RegExp(`^\\s*${key}\\s*=\\s*\\S`, "m").test(env)) {
      fail(`${key} is missing from .env, so scrobbling wouldn't work in this build.`);
    }
  }

  const changelog = read("CHANGELOG.md");
  const next = section(changelog, "Next");
  if (next === null) fail('CHANGELOG.md has no "## Next" section.');
  const done = section(changelog, version);
  if (done && next) fail(`CHANGELOG.md has notes under both Next and ${version}. Move them all under ${version}.`);
  const notes = done || next;
  if (!notes && !wanted.test) fail('Nothing is listed under "## Next" in CHANGELOG.md.');
  return { test: wanted.test, changelog, notes: notes || "Test build.", cut: !done && !wanted.test };
}

/** Moves the finished files into release/v<version>/ and checks the update file. */
function collect(version, notes) {
  const setup = `Cinnamon-Setup-${version}.exe`;
  const latest = read("release/latest.yml");
  const sha = createHash("sha512").update(readFileSync(`release/${setup}`)).digest("base64");
  if (!latest.includes(`version: ${version}`) || !latest.includes(sha)) {
    fail("latest.yml doesn't match the installer, so auto-update would refuse it.");
  }
  const dir = `release/v${version}`;
  mkdirSync(dir, { recursive: true });
  for (const f of [setup, `${setup}.blockmap`, "latest.yml"]) renameSync(`release/${f}`, `${dir}/${f}`);
  writeFileSync(
    `${dir}/RELEASE_NOTES.md`,
    `${notes}

### Installing

Download \`${setup}\` below and run it. The installer isn't code-signed yet, so Windows SmartScreen may warn you: choose **More info → Run anyway**. If you already have Cinnamon, it can update itself.
`
  );
  return dir;
}

async function main() {
  const version = (process.argv[2] ?? "").replace(/^v/, "");
  const { test, changelog, notes, cut } = checkInputs(version);
  const before = EDITED.map((p) => [p, readFileSync(p)]);
  const restore = () => before.forEach(([p, data]) => writeFileSync(p, data));
  const stop = () => {
    restore();
    console.error("\nStopped. The version and changelog are as they were.");
    process.exit(1);
  };
  process.on("SIGINT", stop);

  console.log(`Preparing Cinnamon ${version}${test ? " (test build)" : ""}\n`);
  let dir;
  try {
    // Waits for all three even if one fails, so nothing is still running after.
    const checks = await Promise.allSettled([
      run("npm run typecheck", "Typecheck"),
      run("npm test", "Tests"),
      buildHelper(),
    ]);
    const broken = checks.filter((c) => c.status === "rejected");
    if (broken.length) fail(broken.map((c) => c.reason.message).join("\n\n"));

    await run(`npm version ${version} --no-git-tag-version --allow-same-version`, "Version set");
    if (cut) {
      const now = new Date();
      const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
      const text = cutRelease(changelog, version, date);
      writeFileSync("CHANGELOG.md", changelog.includes("\r\n") ? text.replace(/\n/g, "\r\n") : text);
    }
    await run("npm run dist -- --publish never", "Installer built");
    await checkPackaged(resolve("release/win-unpacked/Cinnamon.exe"), version);
    console.log("  ok  Packaged app starts");
    dir = collect(version, notes);
  } catch (e) {
    restore();
    console.error(`\n${e.message}\n\nNot ready. The version and changelog are as they were.`);
    process.exitCode = 1;
    return;
  } finally {
    process.off("SIGINT", stop);
  }

  if (test) {
    restore();
    console.log(`\nTest build ready in ${dir}. Send testers the installer; don't publish it as a release.`);
    return;
  }
  console.log(`
Ready in ${dir}. Nothing has been committed or published.

  1. Run the installer and try the app.
  2. Commit and push the version and changelog.
  3. Draft a release at https://github.com/xigbotic/cinnamon/releases/new
     with the tag v${version}, the text of RELEASE_NOTES.md, and the other three files.

Copies people already have update themselves once it's published.`);
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
