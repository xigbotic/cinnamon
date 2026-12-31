// Opens the packaged app with a throwaway profile and checks that it comes up.
// Your own settings, Discord status and Last.fm account aren't touched.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

/** Runs a check until it gives something truthy, or gives up. */
async function until(check, seconds) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(400)) {
    const got = await check().catch(() => null);
    if (got) return got;
  }
  return null;
}

/** Throws with the reason if the app doesn't start properly. */
export async function checkPackaged(exe, version) {
  const profile = mkdtempSync(join(tmpdir(), "cinnamon-check-"));
  writeFileSync(
    join(profile, "cinnamon.json"),
    JSON.stringify({ discordEnabled: false, hotkeys: false, visualizerAudio: false, onboarded: true })
  );
  const port = await freePort();
  const app = spawn(exe, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`], { stdio: "ignore" });
  const exited = new Promise((r) => {
    app.on("exit", () => r(true));
    app.on("error", () => r(true));
  });
  try {
    const page = await until(async () => {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      return list.find((t) => /index\.html/.test(t.url));
    }, 25);
    if (!page) throw new Error("the app's window never opened");

    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error("couldn't connect to the app's window"));
    });
    const errors = [];
    const replies = new Map();
    let id = 0;
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.method === "Runtime.exceptionThrown") {
        const e = d.params.exceptionDetails;
        errors.push(e.exception?.description ?? e.text);
      }
      replies.get(d.id)?.(d.result);
    };
    const send = (method, params) =>
      new Promise((r) => {
        replies.set(++id, r);
        ws.send(JSON.stringify({ id, method, params }));
      });
    await send("Runtime.enable"); // also replays errors from before we connected

    const look = `(async () => {
      const [s, log] = await Promise.all([window.cinnamon.getSettings(), window.cinnamon.getLogs()]);
      return {
        version: s.version,
        visualizers: document.querySelectorAll(".viz-opt").length,
        settings: document.getElementById("vizQuality").children.length > 0,
        helper: log.includes("[sidecar] ready"),
      };
    })()`;
    let seen = null;
    const ready = await until(async () => {
      seen = (await send("Runtime.evaluate", { expression: look, awaitPromise: true, returnByValue: true }))?.result?.value;
      return seen?.visualizers > 1 && seen.settings && seen.helper;
    }, 20);
    await wait(1000); // anything that breaks just after start-up
    if (errors.length) throw new Error(`the app logged an error: ${errors[0]}`);
    if (!seen) throw new Error("the app's window didn't respond");
    if (!seen.helper) throw new Error("the music helper didn't start");
    if (!ready) throw new Error("the settings page didn't load");
    if (seen.version !== version) throw new Error(`the app says it's ${seen.version}, not ${version}`);
    send("Browser.close");
  } finally {
    // Only the copy started here, and the helper it started.
    if (!(await Promise.race([exited, wait(6000)]))) spawnSync("taskkill", ["/pid", String(app.pid), "/t", "/f"]);
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    } catch {
      /* Windows clears its temp folder itself */
    }
  }
}
