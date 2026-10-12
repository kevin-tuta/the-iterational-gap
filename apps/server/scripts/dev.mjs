// Starts the local server (`wrangler dev`), unless one is already running.
//
// Two local servers share one storage folder (.wrangler), so a second one fights the first over the
// rooms' database ("database is locked") and wrangler quietly gives it the next port. This checks first.
import { spawn } from "node:child_process";

const PORT = 8787;
const url = `http://localhost:${PORT}`;

async function alreadyRunning() {
  try {
    const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok && (await res.json()).ok === true;
  } catch {
    return false;
  }
}

if (await alreadyRunning()) {
  console.log(`\nThe game server is already running at ${url}\n`);
  console.log("No need to start another: it serves the latest client build after `pnpm client:build` (refresh the page).");
  console.log("To restart it, press x in the terminal where it is running, then run this again.\n");
  process.exit(0);
}

const child = spawn("wrangler", ["dev", "--port", String(PORT), ...process.argv.slice(2)], { stdio: "inherit", shell: process.platform === "win32" });
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
