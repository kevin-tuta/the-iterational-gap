// Starts the local server (`wrangler dev`), unless one is already running.
//
// Two local servers share one storage folder (.wrangler), so a second one fights the first over the
// rooms' database ("database is locked"). This checks first. When the usual port is taken wrangler
// quietly gives a server the next one, so a server left running may be a few ports up: all are checked.
import { spawn } from "node:child_process";

const PORT = 8787;
/** Ports a game server may have ended up on: the usual one and the next few. */
const PORTS = Array.from({ length: 10 }, (_, i) => PORT + i);

/** Whether a game server (this app, by its health check) answers on a port. */
async function runningOn(port) {
  try {
    const res = await fetch(`http://localhost:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok && (await res.json()).ok === true;
  } catch {
    return false;
  }
}

const answers = await Promise.all(PORTS.map(runningOn));
const found = PORTS.filter((_, i) => answers[i]);
if (found.length > 0) {
  const where = found.map((port) => `http://localhost:${port}`).join(" and ");
  console.log(`\nThe game server is already running at ${where}\n`);
  console.log("No need to start another: it serves the latest client build after `pnpm client:build` (refresh the page).");
  console.log("To restart it, press x in the terminal where it is running, then run this again.");
  if (found.length > 1) console.log("More than one is running, and they share one database: stop all but one (x in each terminal).");
  console.log("");
  process.exit(0);
}

const child = spawn("wrangler", ["dev", "--port", String(PORT), ...process.argv.slice(2)], { stdio: "inherit", shell: process.platform === "win32" });
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
