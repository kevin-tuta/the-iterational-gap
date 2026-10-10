import {
  DrawingEngine,
  type EngineState,
  MAX_SIZE_PX,
  MIN_SIZE_PX,
  ReplayPlayer,
  TOOLS_INFO,
  type Tool,
  colorName,
  hexToHsv,
  hsvToHex,
  normalizeHex,
  traceStroke,
} from "@dtg/drawing";
import { countPoints, type Drawing, type Point } from "@dtg/protocol";
import { type IconName, iconSvg, timerRingSvg } from "@dtg/ui";
import { css } from "./styles.js";

/**
 * Drawing lab: a standalone test page for milestone 2. The drawing screen from the mockups
 * (phone, tablet and PC layouts), backed by the real engine, with a time-lapse replay of what
 * you drew. Everything stays on the device.
 */

const PROMPTS = ["A cat riding a skateboard", "A dragon at the dentist", "A haunted vending machine", "A penguin delivering pizza", "The moon eating a sandwich", "A robot walking a dog"];
const ROUND_SECONDS = 90;

/* ---------------------------------------------------------------- tiny DOM helper */

type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | undefined)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === "function") el.addEventListener(k.replace(/^on/, ""), v);
    else if (k === "html") el.innerHTML = String(v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids) if (kid !== null && kid !== undefined) el.append(kid);
  return el;
}
const icon = (name: IconName, size = 22, style = "") => {
  const span = document.createElement("span");
  span.style.display = "contents";
  span.innerHTML = iconSvg(name, size, style);
  return span;
};

/* ---------------------------------------------------------------- state */

const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);

let storage: Storage | null = null;
try {
  storage = window.localStorage;
} catch {
  storage = null;
}

let prompt = PROMPTS[Math.floor(Math.random() * PROMPTS.length)]!;
let deadline = Date.now() + ROUND_SECONDS * 1000;
let editColours = false;
const syncers: ((s: EngineState) => void)[] = [];
const onState = (fn: (s: EngineState) => void) => syncers.push(fn);

/* ---------------------------------------------------------------- layout skeleton */

const app = h("div", { class: "app" });
document.body.appendChild(app);

// Header
const promptEl = h("div", { class: "prompt" }, prompt);
const ringEl = h("div", { class: "ring", role: "timer", "aria-label": "Time left" });
const barFill = h("div", { class: "fill" });
const barText = h("span", {}, "1:30");
const penPill = h("button", { class: "pill", type: "button", onclick: () => engine.setPenMode(!engine.state.penMode) });
const doneBtn = h("button", { class: "done", type: "button", "aria-label": "Submit drawing", onclick: () => finish("done") }, "Done");
const header = h(
  "header",
  { class: "hdr" },
  h("div", { class: "titles" }, h("div", { class: "lbl" }, "Round 3 of 8 · Draw this"), promptEl),
  penPill,
  ringEl,
  h("div", { class: "bar" }, h("div", { class: "track" }, barFill), barText),
  h("div", { class: "pcdone" }, doneBtn),
);

// Middle: rails + stage + PC panel
const mid = h("div", { class: "mid" });
const rail = h("nav", { class: "rail", "aria-label": "Drawing tools" });
const center = h("div", { class: "center" });
const stageWrap = h("div", { class: "stagewrap" });
const rrail = h("div", { class: "rrail", "aria-label": "Colours" });
const pcpanel = h("aside", { class: "pcpanel" });
mid.append(rail, center, rrail, pcpanel);
center.append(stageWrap);
app.append(header, mid);

const engine = new DrawingEngine(stageWrap, { storage, margin: 0 });
// Phones keep the canvas right under the prompt, as in the mockup; bigger screens centre it.
const phoneQuery = window.matchMedia("(max-width: 699px)");
const align = () => engine.setAlign(phoneQuery.matches ? "top" : "center");
phoneQuery.addEventListener("change", align);
align();
engine.bindKeyboard(window);

/* ---------------------------------------------------------------- shared controls */

function zoomPill(): HTMLElement {
  const pct = h("span", { class: "pct", "aria-live": "polite" }, "100%");
  onState((s) => (pct.textContent = `${Math.round(s.zoom * 100)}%`));
  return h(
    "div",
    { class: "zoompill" },
    h("button", { class: "ib", type: "button", "aria-label": "Zoom out", onclick: () => engine.zoomBy(0.8) }, icon("minus")),
    pct,
    h("button", { class: "ib", type: "button", "aria-label": "Zoom in", onclick: () => engine.zoomBy(1.25) }, icon("plus")),
    h("span", { class: "sep" }),
    h("button", { class: "ib", type: "button", "aria-label": "Fit canvas to screen", onclick: () => engine.fit() }, icon("fit")),
  );
}

const toolIcon = (t: Tool): IconName => (t === "shapes" ? "shapes" : t === "eyedropper" ? "eyedropper" : t);

function swatch(hex: string, small = false): HTMLButtonElement {
  const b = h("button", {
    class: `sw${small ? " small" : ""}`,
    type: "button",
    style: `background:${hex}`,
    "aria-label": colorName(hex),
    title: colorName(hex),
    onclick: () => {
      if (editColours && !small) {
        engine.colors.unpin(hex);
        renderSwatches();
        return;
      }
      engine.setColor(hex);
    },
  });
  b.dataset.hex = hex;
  return b;
}

const swatchHosts: { el: HTMLElement; kind: "row" | "sheet" | "rail" | "pc" }[] = [];
function renderSwatches(): void {
  const pinned = engine.colors.pinned;
  const recent = engine.colors.recent;
  for (const host of swatchHosts) {
    host.el.replaceChildren();
    if (host.kind === "row") {
      for (const c of pinned.slice(0, 6)) host.el.append(swatch(c));
      host.el.append(h("button", { class: "addsw", type: "button", "aria-label": "More colours", onclick: () => openSheet(true) }, icon("plus")));
    } else if (host.kind === "sheet" || host.kind === "pc") {
      for (const c of pinned) {
        const s = swatch(c);
        if (editColours) s.classList.add("edit");
        host.el.append(s);
      }
      host.el.append(h("button", { class: "addsw", type: "button", "aria-label": "Pin current colour", title: "Pin current colour", onclick: () => { engine.colors.pin(engine.state.color); renderSwatches(); toast("Colour pinned"); } }, icon("plus")));
    } else {
      host.el.append(h("div", { class: "lbl" }, "Colours"));
      for (const c of pinned.slice(0, 8)) host.el.append(swatch(c));
      host.el.append(h("div", { class: "divider", style: "width:48px" }));
      for (const c of recent.slice(0, 3)) host.el.append(swatch(c, true));
      host.el.append(h("button", { class: "sqbtn", type: "button", "aria-label": "Eyedropper", style: "width:56px;height:56px", "data-eye": "1", onclick: () => engine.setTool("eyedropper") }, icon("eyedropper")));
      host.el.append(h("button", { class: "sw rainbow", type: "button", style: "width:56px;height:56px;border-radius:16px", "aria-label": "Custom colour picker", onclick: () => openSheet(true) }));
    }
  }
  for (const r of recentHosts) {
    r.replaceChildren(...recent.slice(0, 4).map((c) => swatch(c, true)));
  }
  syncState(engine.state);
}
const recentHosts: HTMLElement[] = [];

function sliders(): HTMLElement {
  const sizeVal = h("span", {}, "6 px");
  const opVal = h("span", {}, "100%");
  const size = h("input", { type: "range", min: MIN_SIZE_PX, max: MAX_SIZE_PX, value: 6, "aria-label": "Size", oninput: (e) => engine.setSize(Number((e.target as HTMLInputElement).value)) });
  const op = h("input", { type: "range", min: 5, max: 100, value: 100, "aria-label": "Opacity", oninput: (e) => engine.setOpacity(Number((e.target as HTMLInputElement).value) / 100) });
  onState((s) => {
    sizeVal.textContent = `${s.sizePx} px`;
    opVal.textContent = `${Math.round(s.opacity * 100)}%`;
    if (document.activeElement !== size) size.value = String(s.sizePx);
    if (document.activeElement !== op) op.value = String(Math.round(s.opacity * 100));
  });
  return h(
    "div",
    {},
    h("div", { class: "slider" }, h("div", { class: "row" }, h("span", { class: "lbl" }, "Size"), sizeVal), size),
    h("div", { class: "slider" }, h("div", { class: "row" }, h("span", { class: "lbl" }, "Opacity"), opVal), op),
  );
}

/** Stroke preview, drawn with the real renderer. */
function preview(wide = false): HTMLCanvasElement {
  const c = h("canvas", { class: `preview${wide ? " wide" : ""}`, "aria-label": "Stroke preview" });
  const W = wide ? 600 : 300;
  const H = wide ? 130 : 300;
  c.width = W;
  c.height = H;
  onState((s) => {
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    if (s.tool === "fill" || s.tool === "eyedropper") {
      ctx.fillStyle = s.color;
      ctx.globalAlpha = s.opacity;
      ctx.beginPath();
      ctx.roundRect(W * 0.15, H * 0.2, W * 0.7, H * 0.6, 12);
      ctx.fill();
      return;
    }
    const pts: Point[] = [];
    for (let i = 0; i <= 40; i++) {
      const f = i / 40;
      const x = 0.08 + f * 0.84;
      const y = wide ? 0.5 + Math.sin(f * Math.PI * 2) * 0.12 : 0.5 + Math.sin(f * Math.PI * 2) * 0.18;
      pts.push([x, (y * H) / W, 0.3 + 0.6 * Math.sin(f * Math.PI), i * 10]);
    }
    const tool = s.tool === "shapes" ? "pen" : s.tool;
    const off = document.createElement("canvas");
    off.width = W;
    off.height = W;
    const octx = off.getContext("2d")!;
    traceStroke(octx, { tool, color: s.color, size: s.sizePx / 1000, id: 1 }, pts, W, { bg: "#ffffff", complete: true });
    ctx.globalAlpha = tool === "eraser" ? 1 : s.opacity * (tool === "highlighter" ? 0.38 : tool === "pencil" ? 0.9 : 1);
    ctx.globalCompositeOperation = tool === "highlighter" ? "multiply" : "source-over";
    if (tool === "eraser") {
      ctx.fillStyle = "#111214";
      ctx.fillRect(0, H * 0.35, W, H * 0.3);
    }
    ctx.drawImage(off, 0, 0);
    ctx.globalCompositeOperation = "source-over";
  });
  return c;
}

/** HSV colour picker (saturation/value square, hue slider, hex field, eyedropper). */
function picker(): HTMLElement {
  const sv = h("div", { class: "sv", role: "slider", "aria-label": "Saturation and brightness" });
  const svKnob = h("div", { class: "knob" });
  sv.append(svKnob);
  const hue = h("div", { class: "hue", role: "slider", "aria-label": "Hue" });
  const hueKnob = h("div", { class: "knob" });
  hue.append(hueKnob);
  const hex = h("input", { type: "text", value: "#111214", "aria-label": "Hex colour", spellcheck: "false", autocomplete: "off" });
  let hsv = hexToHsv(engine.state.color);
  const paint = () => {
    sv.style.background = `linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(${hsv.h},100%,50%))`;
    svKnob.style.left = `${hsv.s * 100}%`;
    svKnob.style.top = `${(1 - hsv.v) * 100}%`;
    svKnob.style.background = hsvToHex(hsv);
    hueKnob.style.left = `${(hsv.h / 360) * 100}%`;
    hueKnob.style.background = `hsl(${hsv.h},100%,50%)`;
  };
  const drag = (el: HTMLElement, fn: (fx: number, fy: number) => void) => {
    const go = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      fn(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
      paint();
      engine.setColor(hsvToHex(hsv));
    };
    el.addEventListener("pointerdown", (e) => {
      el.setPointerCapture(e.pointerId);
      go(e);
      const move = (ev: PointerEvent) => go(ev);
      const up = () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        engine.colors.use(engine.state.color);
        renderSwatches();
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
    });
  };
  drag(sv, (fx, fy) => (hsv = { ...hsv, s: fx, v: 1 - fy }));
  drag(hue, (fx) => (hsv = { ...hsv, h: fx * 359.9 }));
  hex.addEventListener("change", () => {
    const n = normalizeHex(hex.value);
    if (n) {
      engine.setColor(n);
      engine.colors.use(n);
      renderSwatches();
    } else hex.value = engine.state.color;
  });
  onState((s) => {
    if (hsvToHex(hsv) !== s.color) hsv = hexToHsv(s.color);
    if (document.activeElement !== hex) hex.value = s.color;
    paint();
  });
  const eye = h("button", { class: "ib", type: "button", "aria-label": "Eyedropper", "data-eye": "1", style: "border:1px solid var(--c-control);border-radius:10px;width:44px;height:44px", onclick: () => engine.setTool("eyedropper") }, icon("eyedropper"));
  return h("div", { class: "picker" }, sv, hue, h("div", { class: "hexrow" }, h("span", { class: "lbl" }, "Hex"), hex, eye));
}

function eraserModes(): HTMLElement {
  const pix = h("button", { type: "button", onclick: () => engine.setEraserMode("pixel") }, "Rub out pixels");
  const str = h("button", { type: "button", onclick: () => engine.setEraserMode("stroke") }, "Whole strokes");
  const seg = h("div", { class: "seg", role: "group", "aria-label": "Eraser mode" }, pix, str);
  onState((s) => {
    seg.style.display = s.tool === "eraser" ? "flex" : "none";
    pix.setAttribute("aria-pressed", String(s.eraserMode === "pixel"));
    str.setAttribute("aria-pressed", String(s.eraserMode === "stroke"));
  });
  return seg;
}

/* ---------------------------------------------------------------- phone: swatch row, hint, bottom bar, sheet */

const swRow = h("div", { class: "swrow", "aria-label": "Colours" });
swatchHosts.push({ el: swRow, kind: "row" });
const hint = h("div", { class: "hint" });
center.append(swRow, hint);
stageWrap.append(zoomPill());

const undoBtn = h("button", { class: "sq", type: "button", "aria-label": "Undo", onclick: () => engine.undo() }, icon("undo", 26));
const redoBtn = h("button", { class: "sq", type: "button", "aria-label": "Redo", onclick: () => engine.redo() }, icon("redo", 26));
const chipIcon = h("span", { style: "display:contents" });
const chipName = h("span", { class: "name" }, "Pen");
const chipDot = h("span", { class: "dot" });
const chipPx = h("span", { class: "px" });
const chip = h("button", { class: "chip", type: "button", onclick: () => openSheet(false) }, chipIcon, chipName, chipDot, chipPx, h("span", { class: "chev" }, icon("chevronUp")));
const phoneDone = h("button", { class: "done", type: "button", onclick: () => finish("done") }, "Done");
const bottom = h("div", { class: "bottom" }, undoBtn, redoBtn, chip, phoneDone);
app.append(bottom);
onState((s) => {
  undoBtn.disabled = !s.canUndo;
  redoBtn.disabled = !s.canRedo;
  const info = TOOLS_INFO.find((t) => t.tool === s.tool);
  chipIcon.replaceChildren(icon(toolIcon(s.tool), 22, "color:var(--c-accent)"));
  chipName.textContent = info?.label ?? "Eyedropper";
  chipDot.style.background = s.color;
  chipPx.innerHTML = `${s.sizePx}<br>px`;
  chip.setAttribute("aria-label", `Open tools: ${chipName.textContent}, ${colorName(s.color)}, ${s.sizePx} pixels`);
});

const scrim = h("div", { class: "scrim", onclick: () => closeSheet() });
const sheetPicker = picker();
const sheetSw = h("div", { class: "swgrid" });
swatchHosts.push({ el: sheetSw, kind: "sheet" });
const sheetRecent = h("div", { style: "display:flex;gap:10px" });
recentHosts.push(sheetRecent);
const editLink = h("button", { class: "link", type: "button", onclick: () => { editColours = !editColours; editLink.textContent = editColours ? "Finish" : "Edit"; renderSwatches(); } }, "Edit");
const sheetTools = h("div", { class: "toolgrid" });
for (const t of TOOLS_INFO) {
  const b = h("button", { class: "tool", type: "button", "data-tool": t.tool, "aria-label": t.label, onclick: () => engine.setTool(t.tool) }, icon(toolIcon(t.tool), 26), t.tool === "highlighter" ? "Highlight" : t.tool === "shapes" ? "Shapes" : t.label);
  sheetTools.append(b);
}
const sheetPickerBtn = h("button", { class: "sqbtn rainbow sw", type: "button", "aria-label": "Custom colour picker", style: "border-radius:16px", onclick: () => sheetPicker.classList.toggle("open") });
const sheet = h(
  "div",
  { class: "sheet", role: "dialog", "aria-label": "Tools" },
  h("div", { class: "grab" }),
  h("div", { class: "sheethead" }, h("h2", {}, "Tools"), h("button", { class: "round", type: "button", "aria-label": "Close tools", onclick: () => closeSheet() }, icon("chevronDown"))),
  sheetTools,
  eraserModes(),
  h("div", { class: "sliders" }, sliders(), preview()),
  h("div", { class: "colhead" }, h("span", { class: "lbl" }, "My colours"), editLink),
  sheetSw,
  h("div", { class: "recentrow" }, h("span", { class: "lbl" }, "Recent"), sheetRecent, h("span", { class: "spacer" }), h("button", { class: "sqbtn", type: "button", "aria-label": "Eyedropper", "data-eye": "1", onclick: () => { engine.setTool("eyedropper"); closeSheet(); } }, icon("eyedropper", 24)), sheetPickerBtn),
  sheetPicker,
);
app.append(scrim, sheet);
function openSheet(withPicker: boolean) {
  sheet.classList.add("open");
  scrim.classList.add("open");
  if (withPicker) sheetPicker.classList.add("open");
}
function closeSheet() {
  sheet.classList.remove("open");
  scrim.classList.remove("open");
  sheetPicker.classList.remove("open");
  if (editColours) editLink.click();
}

/* ---------------------------------------------------------------- tablet rails + popover; PC rows */

const popover = h("div", { class: "popover" });
const popTitle = h("span", {}, "Pen");
const popPressure = h("small", {}, "PRESSURE ON");
popover.append(h("h3", {}, popTitle, popPressure), preview(true), eraserModes(), h("div", { style: "margin-top:14px" }, sliders()));
stageWrap.append(popover);
onState((s) => {
  popTitle.textContent = TOOLS_INFO.find((t) => t.tool === s.tool)?.label ?? "Eyedropper";
  popPressure.textContent = s.pressureSource === "pen" ? "PRESSURE ON" : "SIMULATED PRESSURE";
});

for (const t of TOOLS_INFO) {
  rail.append(
    h("button", {
      class: "railbtn",
      type: "button",
      "data-tool": t.tool,
      "aria-label": t.label,
      title: `${t.label} (${t.key})`,
      onclick: () => {
        if (engine.state.tool === t.tool) popover.classList.toggle("open");
        else {
          engine.setTool(t.tool);
          popover.classList.add("open");
        }
      },
    }, icon(toolIcon(t.tool), 26)),
  );
}
const railUndo = h("button", { class: "railbtn", type: "button", "aria-label": "Undo", onclick: () => engine.undo() }, icon("undo", 26));
const railRedo = h("button", { class: "railbtn", type: "button", "aria-label": "Redo", onclick: () => engine.redo() }, icon("redo", 26));
rail.append(h("div", { class: "divider", style: "width:56px;align-self:center" }), railUndo, railRedo);

const pcRows = h("div", { class: "pcrows" });
pcRows.append(h("div", { class: "lbl", style: "padding:0 12px 8px" }, "Tools"));
for (const t of TOOLS_INFO) {
  pcRows.append(h("button", { class: "toolrow", type: "button", "data-tool": t.tool, onclick: () => engine.setTool(t.tool) }, icon(toolIcon(t.tool), 20), t.label, h("span", { class: "key" }, t.key)));
}
const pcUndo = h("button", { class: "toolrow", type: "button", onclick: () => engine.undo() }, icon("undo", 20), "Undo", h("span", { class: "key" }, "Ctrl Z"));
const pcRedo = h("button", { class: "toolrow", type: "button", onclick: () => engine.redo() }, icon("redo", 20), "Redo", h("span", { class: "key" }, "Ctrl Y"));
pcRows.append(
  h("div", { class: "divider" }),
  h("div", { class: "lbl", style: "padding:0 12px 8px" }, "Edit"),
  pcUndo,
  pcRedo,
  h("button", { class: "toolrow danger", type: "button", onclick: () => confirmClear() }, icon("trash", 20), "Clear canvas"),
  h("div", { class: "divider" }),
  eraserModes(),
);
rail.append(pcRows);
onState((s) => {
  railUndo.disabled = pcUndo.disabled = !s.canUndo;
  railRedo.disabled = pcRedo.disabled = !s.canRedo;
});

swatchHosts.push({ el: rrail, kind: "rail" });

const pcSw = h("div", { class: "swgrid" });
swatchHosts.push({ el: pcSw, kind: "pc" });
const pressureLbl = h("span", { style: "font-size:12px;color:var(--c-text-muted)" });
onState((s) => (pressureLbl.textContent = `Pressure: ${s.pressureSource === "pen" ? "pen" : `simulated${s.lastPointer ? ` (${s.lastPointer === "touch" ? "finger" : s.lastPointer})` : ""}`}`));
pcpanel.append(
  h("div", { class: "lbl" }, "Colour"),
  picker(),
  h("div", { class: "colhead", style: "margin-top:16px" }, h("span", { class: "lbl" }, "My colours"), h("button", { class: "link", type: "button", onclick: () => { engine.colors.pin(engine.state.color); renderSwatches(); toast("Colour pinned"); } }, "Pin current")),
  pcSw,
  h("div", { class: "divider" }),
  h("div", { class: "colhead" }, h("span", { class: "lbl" }, "Brush"), pressureLbl),
  preview(true),
  h("div", { style: "margin-top:14px" }, sliders()),
);

const pcfoot = h("div", { class: "pcfoot" }, zoomPill(), h("span", { class: "hintpc" }, "Scroll to zoom · hold Space and drag to pan · [ ] size"));
center.append(pcfoot);

/* ---------------------------------------------------------------- state sync */

function syncState(s: EngineState): void {
  for (const el of document.querySelectorAll<HTMLElement>("[data-tool]")) el.setAttribute("aria-pressed", String(el.dataset.tool === s.tool));
  for (const el of document.querySelectorAll<HTMLElement>("[data-eye]")) el.setAttribute("aria-pressed", String(s.tool === "eyedropper"));
  for (const el of document.querySelectorAll<HTMLElement>(".sw[data-hex]")) el.setAttribute("aria-pressed", String(el.dataset.hex === s.color));
  penPill.replaceChildren(icon("pen", 18), s.penMode ? "Pencil mode · fingers pan and zoom" : "Fingers draw · tap to use pencil mode");
  penPill.style.display = s.penMode || s.lastPointer === "pen" ? "" : "none";
  hint.innerHTML = s.penMode
    ? `Pencil mode: fingers pan and zoom · <b data-pen-off>let fingers draw</b>`
    : "Pinch to zoom · two-finger tap to undo";
  for (const fn of syncers) fn(s);
}
hint.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).dataset.penOff !== undefined) engine.setPenMode(false);
});
engine.on(syncState);
renderSwatches();

/* ---------------------------------------------------------------- timer */

function tick(): void {
  const left = Math.max(0, deadline - Date.now());
  const sec = Math.ceil(left / 1000);
  const label = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  ringEl.innerHTML = `${timerRingSvg(left / (ROUND_SECONDS * 1000))}<span>${label}</span>`;
  barFill.style.width = `${(left / (ROUND_SECONDS * 1000)) * 100}%`;
  barText.textContent = label;
  ringEl.setAttribute("aria-label", `${sec} seconds left`);
  if (left <= 0 && !replay.classList.contains("open")) finish("time");
}
let timer = setInterval(tick, 250);
tick();

/* ---------------------------------------------------------------- clear confirmation */

const modal = h("div", { class: "modal", role: "dialog", "aria-modal": "true" });
app.append(modal);
function confirmClear(): void {
  modal.replaceChildren(
    h(
      "div",
      { class: "card" },
      h("h2", {}, "Clear the canvas?"),
      h("p", {}, "Everything on the canvas goes. You can still undo it."),
      h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: () => modal.classList.remove("open") }, "Cancel"), h("button", { class: "btn danger", type: "button", onclick: () => { engine.clear(); modal.classList.remove("open"); } }, "Clear")),
    ),
  );
  modal.classList.add("open");
}
window.addEventListener("keydown", (e) => {
  if ((e.key === "Delete" || e.key === "Backspace") && !(e.target as HTMLElement).closest("input")) confirmClear();
  if (e.key === "Escape") {
    modal.classList.remove("open");
    closeSheet();
    popover.classList.remove("open");
  }
});
// Long-press on undo (phone) offers clear, since there's no room for a clear button.
let pressTimer: ReturnType<typeof setTimeout> | null = null;
undoBtn.addEventListener("pointerdown", () => (pressTimer = setTimeout(() => confirmClear(), 650)));
undoBtn.addEventListener("pointerup", () => pressTimer && clearTimeout(pressTimer));
undoBtn.addEventListener("pointerleave", () => pressTimer && clearTimeout(pressTimer));

/* ---------------------------------------------------------------- replay */

const replay = h("div", { class: "replay", role: "dialog", "aria-label": "Time-lapse replay" });
app.append(replay);
let player: ReplayPlayer | null = null;

function finish(why: "done" | "time"): void {
  const drawing = engine.getDrawing();
  clearInterval(timer);
  showReplay(drawing, why);
}

function showReplay(drawing: Drawing, why: "done" | "time"): void {
  player?.destroy();
  const canvas = h("canvas", { "aria-label": "Time-lapse of your drawing" });
  const scrub = h("input", { type: "range", min: 0, max: 1000, value: 0, "aria-label": "Scrub" });
  const playBtn = h("button", { class: "ib", type: "button", "aria-label": "Play or pause", style: "border:1px solid var(--c-control)" });
  const speedBtn = h("button", { class: "btn", type: "button" }, "1×");
  const json = JSON.stringify(drawing);
  const stats = h(
    "div",
    { class: "stats" },
    `${drawing.ops.length} operations · ${countPoints(drawing).toLocaleString()} points · ${(json.length / 1024).toFixed(1)} KB · drew for ${(drawing.dur / 1000).toFixed(1)} s`,
  );
  replay.replaceChildren(
    h("h2", {}, why === "time" ? "Time's up! Auto-submitted:" : "Your drawing, as a time-lapse"),
    h("div", { class: "lbl" }, prompt),
    canvas,
    h("div", { class: "controls" }, playBtn, scrub, speedBtn),
    stats,
    h(
      "div",
      { class: "actions", style: "justify-content:center" },
      h("button", { class: "btn", type: "button", onclick: () => closeReplay(false) }, "Keep drawing"),
      h("button", { class: "btn", type: "button", onclick: (e) => void copyJson(json, e.currentTarget as HTMLButtonElement) }, icon("download", 18), " Copy JSON"),
      h("button", { class: "btn primary", type: "button", onclick: () => closeReplay(true) }, "Draw something new"),
    ),
  );
  replay.classList.add("open");
  const size = Math.round(Math.min(1200, Math.max(400, canvas.getBoundingClientRect().width * Math.min(devicePixelRatio || 1, 2))));
  player = new ReplayPlayer(drawing, canvas, size, { maxDurationMs: 12_000 });
  const p = player;
  const setIcon = () => playBtn.replaceChildren(icon(p.playing ? "pause" : "play", 20));
  p.onProgress = (ms, dur) => {
    scrub.value = String(dur ? Math.round((ms / dur) * 1000) : 1000);
  };
  p.onEnd = setIcon;
  playBtn.addEventListener("click", () => {
    if (p.playing) p.pause();
    else if (Number(scrub.value) >= 1000) p.restart();
    else p.play();
    setIcon();
  });
  scrub.addEventListener("input", () => p.seek((Number(scrub.value) / 1000) * p.duration));
  speedBtn.addEventListener("click", () => {
    const next = p.speed === 1 ? 2 : p.speed === 2 ? 4 : 1;
    const ms = (Number(scrub.value) / 1000) * p.duration;
    p.speed = next;
    speedBtn.textContent = `${next}×`;
    p.seek(ms);
  });
  setTimeout(() => {
    p.play();
    setIcon();
  }, 350);
}

function closeReplay(fresh: boolean): void {
  player?.destroy();
  player = null;
  replay.classList.remove("open");
  if (fresh) {
    engine.reset();
    prompt = PROMPTS[(PROMPTS.indexOf(prompt) + 1) % PROMPTS.length]!;
    promptEl.textContent = prompt;
  }
  deadline = Date.now() + ROUND_SECONDS * 1000;
  clearInterval(timer);
  timer = setInterval(tick, 250);
  tick();
}

/** Copies the drawing data; where the clipboard is refused, shows it selected for a manual copy. */
async function copyJson(json: string, btn: HTMLButtonElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(json);
    toast("Drawing data copied");
    return;
  } catch {
    const ta = h("textarea", { readonly: true, "aria-label": "Drawing data", style: "width:min(100%,720px);height:140px;background:var(--c-bg);color:var(--c-text);border:1px solid var(--c-control);border-radius:10px;padding:10px;font:12px ui-monospace,monospace" });
    ta.value = json;
    btn.replaceWith(ta);
    ta.select();
  }
}

/* ---------------------------------------------------------------- toast */

const toastEl = h("div", { class: "toast", role: "status" });
app.append(toastEl);
let toastTimer: ReturnType<typeof setTimeout> | null = null;
function toast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1600);
}
engine.on((s) => {
  if (s.penMode && !sessionPenToastShown) {
    sessionPenToastShown = true;
    toast("Pencil detected: fingers now pan and zoom");
  }
});
let sessionPenToastShown = false;

// Keep the screen awake while drawing, where supported.
async function wake(): Promise<void> {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<unknown> } };
    await nav.wakeLock?.request("screen");
  } catch {
    /* not available here */
  }
}
void wake();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void wake();
});

// Expose for automated tests.
(window as unknown as { dtgLab: unknown }).dtgLab = { engine, finish };
