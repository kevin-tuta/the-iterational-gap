/**
 * Browser check for the play screens (milestones 4 and 5) and the testing bots: one phone plays a whole
 * game against three bots while a big screen watches, from the lobby to the results, then plays again.
 *
 *   pnpm client:build && pnpm --filter @dtg/client e2e:solo
 *
 * Runs against the real room logic (see backend.ts); the room's alarm drives the timers and the bots.
 * Screenshots land in apps/client/e2e/shots/.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, type Page } from "playwright";
import { PROTOCOL_VERSION } from "@dtg/protocol";
import { startBackend } from "./backend.js";

const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, "shots");
mkdirSync(shots, { recursive: true });

let failed = 0;
const check = (ok: boolean, what: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const eventually = async (fn: () => Promise<boolean>, ms = 5000): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await sleep(80);
  }
  return false;
};

const backend = await startBackend({ codes: ["SLWB", "TQRZ"] });
const { origin, rooms, wire } = backend;
const browser = await chromium.launch();
const errors: string[] = [];

async function open(opts: Parameters<typeof browser.newContext>[0], url: string): Promise<Page> {
  const ctx = await browser.newContext(opts);
  await wire(ctx);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    // Fonts are blocked on purpose in these checks.
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(m.text());
  });
  await page.goto(url);
  return page;
}

const visible = async (p: Page, selector: string): Promise<boolean> => (await p.locator(selector).count()) > 0 && p.locator(selector).first().isVisible();
const shot = async (p: Page, name: string): Promise<void> => {
  await p.screenshot({ path: join(shots, name) });
};

/** Draws a few strokes on the phone's drawing canvas. */
async function scribble(p: Page): Promise<void> {
  const box = await p.locator(".dw .dtg-paper").boundingBox();
  if (!box) throw new Error("no paper");
  const at = (fx: number, fy: number) => [box.x + box.width * fx, box.y + box.height * fy] as const;
  const strokes: [number, number][][] = [
    [[0.2, 0.3], [0.4, 0.2], [0.6, 0.3], [0.7, 0.5], [0.6, 0.7], [0.4, 0.75], [0.25, 0.6], [0.2, 0.3]],
    [[0.35, 0.45], [0.38, 0.45]],
    [[0.55, 0.45], [0.58, 0.45]],
    [[0.35, 0.6], [0.45, 0.66], [0.55, 0.6]],
  ];
  for (const s of strokes) {
    const [x0, y0] = at(...s[0]!);
    await p.mouse.move(x0, y0);
    await p.mouse.down();
    for (const pt of s.slice(1)) {
      const [x, y] = at(...pt);
      await p.mouse.move(x, y, { steps: 6 });
    }
    await p.mouse.up();
  }
}

try {
  /* ---------------------------------------------------------------- solo start from the home page */
  const phone = await open({ ...devices["iPhone 13"] }, `${origin}/host`);
  await phone.getByRole("button", { name: "Try Drawing Telephone with bots" }).click();
  await phone.waitForURL(/\/SLWB\?game=telephone&bots=3$/);
  await phone.getByLabel("Your name").fill("Kevin");
  await phone.getByRole("button", { name: "Join room" }).click();
  check(await eventually(async () => (await phone.locator(".tag.bot").count()) === 3), "Try Drawing Telephone with bots: three bots join the host's lobby");
  check(await eventually(async () => new URL(phone.url()).search === ""), "...and the ?bots link is tidied away (a refresh won't add more)");
  check(!(await phone.getByRole("button", { name: "Next: game options" }).isDisabled()), "the vote can be closed with one person and three bots");

  /* ---------------------------------------------------------------- bots, in the lobby (no big screen yet, so the phone hosts) */
  await phone.getByRole("button", { name: "Add a bot" }).click();
  check(await eventually(async () => (await phone.locator(".tag.bot").count()) === 4), "Add a bot adds a fourth bot");
  await phone.getByRole("button", { name: "Remove 4 bots" }).click();
  check(await eventually(async () => (await phone.locator(".tag.bot").count()) === 0), "Remove bots clears them");
  for (let i = 0; i < 3; i++) await phone.getByRole("button", { name: "Add a bot" }).click();
  check(await eventually(async () => (await phone.locator(".tag.bot").count()) === 3), "bots can be added back");
  check((await phone.getByRole("button", { name: "Less draw" }).count()) === 0, "the lobby has no game settings: they come after the vote");

  /* ---------------------------------------------------------------- the game's options, after the vote */
  await phone.getByRole("button", { name: "Next: game options" }).click();
  await phone.getByRole("button", { name: "Start game" }).waitFor();
  check((await phone.locator("body").innerText()).includes("Drawing Telephone"), "closing the vote shows the chosen game and its options");
  await shot(phone, "20-phone-settings.png");
  const chips = (p: Page) => p.locator(".chip-label").allInnerTexts();
  await phone.getByRole("button", { name: "Less draw" }).click();
  check(await eventually(async () => (await chips(phone)).includes("Draw 60s")), "changing the draw time updates the summary at once");
  check(await eventually(async () => (await phone.locator(".stepper-value").allInnerTexts()).includes("1 min")), "...and the options show the room's new value");
  await phone.getByRole("radio", { name: "Thumbs + favourite" }).click();
  check(await eventually(async () => (await chips(phone)).includes("Thumbs + favourite")), "turning on the favourite vote shows in the summary");
  await phone.getByRole("button", { name: "Back to the vote" }).click();
  await phone.getByRole("button", { name: "Next: game options" }).waitFor();
  check((await phone.locator(".tag.bot").count()) === 3, "the host can go back to the vote, with everyone still there");
  await phone.getByRole("button", { name: "Next: game options" }).click();
  await phone.getByRole("button", { name: "Start game" }).waitFor();
  check((await chips(phone)).includes("Draw 60s"), "...and the options are as they were left");
  // Generations: the default is 3 (7 steps); this game uses 2 (prompt, draw, guess, draw, guess).
  await phone.getByRole("button", { name: "Less generations" }).click();
  check(await eventually(async () => (await chips(phone)).includes("2 generations")), "changing generations shows in the summary");
  check((await phone.locator(".options").innerText()).includes("(5 steps)"), "the options explain how long stories will be");
  await shot(phone, "21-phone-lobby-bots.png");

  const screen = await open({ viewport: { width: 1600, height: 900 } }, `${origin}/screen/SLWB`);
  await screen.getByRole("button", { name: "Start game" }).waitFor();
  check((await screen.locator("body").innerText()).includes("4 players"), "a big screen that joins during setup shows the chosen game and counts the person and the bots");

  /* ---------------------------------------------------------------- the big screen takes over as host */
  check(await eventually(async () => (await phone.locator("body").innerText()).includes("Waiting for the big screen to start the game")), "when a big screen joins, it becomes the host and the phone just plays");
  check((await phone.getByRole("button", { name: "Start game" }).count()) === 0 && (await phone.getByRole("button", { name: "Less draw" }).isDisabled()), "...the phone loses Start, and its options are locked");
  check((await screen.locator("body").innerText()).includes("This screen is the host"), "...and the big screen says it's the host");
  await screen.getByRole("button", { name: "More generations" }).click();
  check(await eventually(async () => (await chips(phone)).includes("3 generations")), "a setting changed on the big screen shows on the phone at once");
  await screen.getByRole("button", { name: "Less generations" }).click();
  check(await eventually(async () => (await chips(phone)).includes("2 generations")), "...and back");
  await shot(screen, "18-screen-host-lobby.png");
  /* ---------------------------------------------------------------- music on the big screen */
  check(await screen.getByRole("button", { name: "Mute music and sound" }).isVisible(), "the big screen has a music button, top right");
  await screen.getByRole("button", { name: "Lofi" }).click();
  await screen.getByRole("radio", { name: "Jazz" }).click();
  check(await screen.getByRole("button", { name: "Jazz" }).isVisible(), "the music theme can be changed (lofi, classical, jazz, party)");
  check(await eventually(async () => (await screen.locator(".sound-hint").count()) === 0), "after a click the browser allows sound");
  const running = await screen.evaluate(async () => {
    // The page's AudioContext is internal; check that Web Audio runs at all in this browser.
    const C = window.AudioContext;
    const c = new C();
    await c.resume();
    const ok = c.state === "running";
    await c.close();
    return ok;
  });
  check(running, "Web Audio runs on the big screen");
  await screen.getByRole("button", { name: "Mute music and sound" }).click();
  check(await screen.getByRole("button", { name: "Turn on music and sound" }).isVisible(), "the music button mutes");
  check((await screen.evaluate(() => localStorage.getItem("dtg:sound"))) === JSON.stringify({ on: false, theme: "jazz" }), "...and the choice is remembered");
  await screen.getByRole("button", { name: "Turn on music and sound" }).click();
  await shot(screen, "19-screen-lobby-music.png");

  /* ---------------------------------------------------------------- the rounds */
  await screen.getByRole("button", { name: "Start game" }).click();
  await phone.getByLabel("Write a prompt").waitFor({ timeout: 5000 });
  check(await phone.getByRole("timer").isVisible(), "the prompt screen shows a countdown");
  await screen.getByText("Writing prompts").waitFor();
  check(await screen.locator(".join-corner").isVisible(), "during the game the big screen keeps a QR code and the room code in the corner");
  check((await screen.locator(".join-corner-code").innerText()).trim() === "SLWB", "...with the room code");
  check(await phone.getByRole("button", { name: "Full screen" }).first().isVisible(), "phones get a full-screen button where the browser allows it");
  check(await screen.getByRole("button", { name: "Full screen" }).isVisible(), "...and so does the big screen");
  await shot(phone, "22-phone-prompt.png");
  await phone.getByLabel("Write a prompt").fill("A llama learning to surf");
  await phone.getByRole("button", { name: "Send" }).click();
  await phone.getByText("Sent!").waitFor();
  check(true, "after sending, the phone shows it's waiting for the others");
  await shot(phone, "23-phone-waiting.png");
  await shot(screen, "24-screen-round.png");

  // Draw (round 2): the drawing screen with the real engine.
  await phone.locator(".dw").waitFor({ timeout: 15_000 });
  check(true, "bots finish their prompts and the drawing round starts");
  const prompt = (await phone.locator(".dw .prompt").innerText()).trim();
  check(prompt.length > 0, `the phone is asked to draw a prompt ("${prompt}")`);
  check(prompt !== "A llama learning to surf", "...someone else's prompt, never your own");
  await scribble(phone);
  await shot(phone, "25-phone-drawing.png");
  await phone.locator(".dw .bottom .done").click();
  await phone.getByText("Sent!").waitFor();
  check(!(await visible(phone, ".dw")), "Done hands the drawing in and closes the drawing screen");

  // Guess (round 3)
  await phone.getByLabel("What is this?").waitFor({ timeout: 20_000 });
  check(await visible(phone, "canvas.guess-drawing"), "the guess screen shows the previous player's drawing");
  await shot(phone, "26-phone-guess.png");
  await phone.getByLabel("What is this?").fill("a confused duck");
  await phone.getByRole("button", { name: "Send" }).click();

  // Draw again (round 4, the last of four): an animation this time, and let the timer run out to check the auto-submit.
  await phone.locator(".dw").waitFor({ timeout: 20_000 });
  await scribble(phone);
  // On a phone the frame controls live in the tools sheet, opened from the tools chip.
  const openTools = async (): Promise<void> => {
    await phone.locator(".dw .bottom .chip").click();
    await phone.locator(".dw .dsheet.open").waitFor();
  };
  const closeTools = async (): Promise<void> => {
    await phone.getByRole("button", { name: "Close tools" }).click();
    await eventually(async () => !(await phone.locator(".dw .dsheet.open").count()));
  };
  await openTools();
  await phone.getByRole("button", { name: "Copy frame" }).click();
  check(await eventually(async () => (await phone.locator(".dw .fthumb").count()) === 2), "Copy frame adds a second frame (a copy of the first)");
  check((await phone.locator(".dw .bottom .chip").innerText()).includes("2/2"), "the tools chip shows which frame you're on");
  await closeTools();
  await phone.mouse.move(0, 0);
  const paper = (await phone.locator(".dw .dtg-paper").boundingBox())!;
  await phone.mouse.move(paper.x + paper.width * 0.75, paper.y + paper.height * 0.2);
  await phone.mouse.down();
  await phone.mouse.move(paper.x + paper.width * 0.85, paper.y + paper.height * 0.3, { steps: 6 });
  await phone.mouse.up();
  await openTools();
  await phone.getByRole("button", { name: "Add a blank frame" }).click();
  check((await phone.locator(".dw .fthumb").count()) === 3, "Blank frame adds a third frame");
  check((await phone.locator(".dw .onion").evaluate((el) => getComputedStyle(el).display)) === "block", "the previous frame shows faintly underneath the blank one (onion skin)");
  await closeTools();
  await scribble(phone);
  await openTools();
  await phone.getByRole("button", { name: "Play animation" }).click();
  check(await visible(phone, ".dw .flip.on"), "the animation previews on the drawing screen");
  check(!(await phone.locator(".dw .dsheet.open").count()), "...with the tools sheet out of the way");
  await shot(phone, "25b-phone-animate.png");
  await phone.locator(".dw .flip.on").click();
  check(!(await visible(phone, ".dw .flip.on")), "tapping the preview stops it");
  const entry = rooms.get("SLWB")!;
  // Let the bots hand in first (they always do before the deadline), so the reveal has their drawings.
  check(await eventually(async () => entry.room.state.game!.submitted.length === 3, 20_000), "the bots hand in their drawings");
  const deadline = entry.room.state.deadline!;
  // Fast-forward: pull the room's deadline in so we don't wait a full minute.
  entry.room.state.deadline = Date.now() + 2500;
  entry.room.state.closeAt = entry.room.state.deadline + 2500;
  // Re-send the phase so the device sees the new deadline (as on a reconnect).
  const meId = entry.room.state.players.find((p) => !p.bot)!.id;
  for (const [conn, ws] of entry.sockets) {
    if (entry.room.state.conns[conn] !== undefined) {
      ws.send(JSON.stringify({ v: PROTOCOL_VERSION, type: "phase", phase: "draw", game: "telephone", round: 3, totalRounds: 5, deadline: entry.room.state.deadline, task: entry.room.state.conns[conn] === meId ? { kind: "draw", text: prompt } : null }));
    }
  }
  check(deadline > entry.room.state.deadline, "(test) deadline pulled in");
  check(await eventually(async () => !(await visible(phone, ".dw")), 8000), "at zero the drawing is handed in automatically");
  const myLast = entry.room.state.game!.chains.flatMap((c) => c.steps).filter((s) => s.author === meId && s.kind === "drawing" && s.round === 3)[0];
  check((myLast?.drawing?.ops.length ?? 0) > 0, "...with the strokes drawn so far (not blank)");
  check(myLast?.drawing?.frames?.length === 2, "...as a three-frame animation");

  // Guess (round 5, the last of the second generation): someone's drawing, maybe an animation.
  await phone.getByLabel("What is this?").waitFor({ timeout: 20_000 });
  check(true, "the second generation goes on: draw, then guess again");
  await shot(phone, "26b-phone-guess-2.png");
  await phone.getByLabel("What is this?").fill("a wobbly pizza");
  await phone.getByRole("button", { name: "Send" }).click();

  /* ---------------------------------------------------------------- the reveal */
  await phone.locator(".story-list").waitFor({ timeout: 15_000 });
  check(true, "after the last round, the reveal starts on the phone");
  await screen.locator(".big-reveal").waitFor({ timeout: 5000 });
  check(true, "...and on the big screen");
  await sleep(1800);
  await shot(screen, "27-screen-reveal-prompt.png");

  let stories = 0;
  let sawUnmask = false;
  let reacted = false;
  let matchOffered = false;
  let sawCountdown = false;
  // Each step stays up for at least 5 seconds before Next works, so 4 stories take a couple of minutes.
  for (const until = Date.now() + 240_000; Date.now() < until; ) {
    if (await visible(phone, ".fav-grid")) break;
    if (await visible(phone, ".score-list")) break;
    // The big screen hosts, so it paces the reveal (the story's starter could too, from their phone).
    const next = screen.locator(".host-bar .btn.primary");
    if (!(await next.count())) {
      await sleep(150);
      continue;
    }
    if (await next.isDisabled()) {
      if (/\(\d\)$/.test((await next.innerText()).trim())) sawCountdown = true;
      await sleep(150);
      continue;
    }
    const label = (await next.innerText()).trim();
    if (label === "Next" || label === "End story") {
      if (!reacted) {
        const up = phone.locator(".react-btn.up").last();
        const down = phone.locator(".react-btn.down").last();
        if (await up.count()) {
          await up.click();
          await down.click();
          reacted = (await up.getAttribute("aria-pressed")) === "false" && (await down.getAttribute("aria-pressed")) === "true";
          await up.click();
        }
      }
      const match = phone.locator(".react-btn.match");
      if (!matchOffered && (await match.count())) {
        matchOffered = true;
        await match.first().click();
      }
      await sleep(400);
      if (label === "End story" && stories === 0) {
        await sleep(2600); // part-way through the time-lapse
        await shot(phone, "28-phone-reveal.png");
        await shot(screen, "29-screen-reveal-drawing.png");
      }
    } else {
      // The unmask: authors are shown.
      sawUnmask = true;
      if (stories === 0) {
        await phone.locator(".step-author").first().waitFor();
        await shot(phone, "30-phone-unmask.png");
        await screen.locator(".big-unmask").waitFor();
        await shot(screen, "31-screen-unmask.png");
      }
      stories++;
    }
    await next.click();
    await sleep(200);
  }
  check(sawCountdown, "Next waits (with a countdown) until each step has been up for 5 seconds");
  check(reacted, "👍 and 👎 replace each other on a step");
  check(matchOffered, "a guess after a drawing offers ✓ Match");
  check(sawUnmask && stories === 4, `every story is revealed and unmasked (${stories} of 4)`);
  check(entry.room.state.game!.chains.every((c) => c.steps.filter((st) => !st.skipped).length === 5), "every story has 5 steps (2 generations)");

  /* ---------------------------------------------------------------- favourites and results */
  await phone.locator(".fav-grid").waitFor({ timeout: 5000 });
  check((await phone.locator(".fav-option").count()) > 0, "the favourite vote offers other players' drawings and guesses");
  await screen.getByText("Vote on your phone").waitFor();
  await phone.locator(".fav-option").first().click();
  check(await eventually(async () => (await phone.locator(".fav-option[aria-pressed=true]").count()) === 1), "picking a favourite marks it");
  await shot(phone, "32-phone-favourite.png");
  await shot(screen, "33-screen-favourite.png");

  await phone.locator(".score-list").waitFor({ timeout: 15_000 });
  check((await phone.locator(".score-row").count()) === 4, "results list all four players' scores");
  await screen.locator(".results.big").waitFor();
  await sleep(500);
  await shot(phone, "34-phone-results.png");
  await shot(screen, "35-screen-results.png");

  /* ---------------------------------------------------------------- play again */
  check((await phone.getByRole("button", { name: "Play again" }).count()) === 0, "phones don't get Play again when the big screen hosts");
  await screen.getByRole("button", { name: "Play again" }).click();
  await screen.getByRole("button", { name: "Next: game options" }).waitFor();
  check((await phone.locator(".tag.bot").count()) === 3, "play again returns to the lobby with the bots still there");
  check((await phone.locator(".player-name").allInnerTexts()).includes("Kevin"), "...and the player is still in their seat, without being asked their name");
  await screen.getByRole("button", { name: "Next: game options" }).click();
  await screen.getByRole("button", { name: "Start game" }).click();
  await phone.getByLabel("Write a prompt").waitFor({ timeout: 5000 });
  check(true, "a second game starts");

  /* ---------------------------------------------------------------- coming back after leaving by mistake */
  await phone.getByLabel("Write a prompt").fill("A goat in a library");
  await phone.getByRole("button", { name: "Send" }).click();
  await phone.getByText("Sent!").waitFor();
  const seatsBefore = entry.room.state.players.length;
  const myId = entry.room.state.players.find((p) => !p.bot)!.id;
  entry.room.state.game!.scores[myId] = 5;
  await phone.getByRole("button", { name: "Leave room" }).click();
  await phone.getByRole("button", { name: "Tap again to leave" }).click();
  await phone.waitForURL(`${origin}/`);
  check(entry.room.state.players.find((p) => p.id === myId)?.status === "left", "leaving mid-game marks the seat as left");
  await phone.getByLabel("Room code").fill("SLWB");
  await phone.getByRole("button", { name: "Join", exact: true }).click();
  await phone.getByText("Welcome back, Kevin").waitFor({ timeout: 5000 });
  check(true, "typing the room code again offers Return to game");
  await shot(phone, "36-phone-return.png");
  await phone.getByRole("button", { name: "Return to game" }).click();
  check(await eventually(async () => entry.room.state.players.find((p) => p.id === myId)?.connected === true), "Return to game puts the phone back in its own seat");
  check(entry.room.state.players.length === seatsBefore, "...with no duplicate player");
  check(entry.room.state.game!.scores[myId] === 5, "...and the score kept");
  check(await eventually(async () => (await phone.locator("body").innerText()).includes("next guessing round")), "...re-entering at the next guessing round");

  // Another device, same name, while the first is offline: the seat comes back too.
  await phone.context().close();
  check(await eventually(async () => entry.room.state.players.find((p) => p.id === myId)?.connected === false), "(closing the phone takes the seat offline)");
  const other = await open({ ...devices["Pixel 7"] }, `${origin}/SLWB`);
  await other.getByLabel("Your name").fill("kevin");
  await other.getByRole("button", { name: "Join room" }).click();
  check(await eventually(async () => entry.room.state.players.find((p) => p.id === myId)?.connected === true), "joining on another phone with the same name takes back the offline seat");
  check(entry.room.state.players.length === seatsBefore, "...still no duplicate");

  check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  failed++;
  console.log("FAIL unexpected error:", e instanceof Error ? e.stack : e);
  if (errors.length) console.log("page errors:", errors.slice(0, 5).join("\n"));
  if (process.env.E2E_DEBUG) {
    for (const [code, entry] of rooms) {
      const st = entry.room.state;
      console.log(`[room ${code}] phase=${st.phase} round=${st.game?.round} open=${st.game?.roundOpen} submitted=${st.game?.submitted.length} deadline=${st.deadline} closeAt=${st.closeAt} now=${Date.now()}`);
    }
  }
} finally {
  await browser.close();
  backend.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
