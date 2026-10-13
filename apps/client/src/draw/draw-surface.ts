import {
  combineFrames,
  DrawingEngine,
  ReplayRenderer,
  type EngineState,
  MAX_SIZE_PX,
  MIN_SIZE_PX,
  TOOLS_INFO,
  type Tool,
  colorName,
  hexToHsv,
  hsvToHex,
  normalizeHex,
  traceStroke,
} from "@dtg/drawing";
import { FRAME_MS, LIMITS, PATCH, PATCH_SIDES, type Drawing, type PatchSide, type Point } from "@dtg/protocol";
import { type IconName, iconSvg, timerRingSvg } from "@dtg/ui";
import { fullscreenSupported, isFullscreen, onFullscreenChange, toggleFullscreen } from "../fullscreen.js";

/**
 * The drawing screen from the mockups (phone bottom sheet, tablet rails, PC panels) over the real
 * engine, as plain DOM so React never re-renders during a stroke. Ported from the drawing lab;
 * the game screen mounts it, feeds it the time left and gets the drawing back on Done.
 */

export interface DrawSurfaceOptions {
  /** Small line above the prompt, e.g. "Round 3 of 8 · Draw this". */
  label: string;
  prompt: string;
  onDone: () => void;
  /** False for a still picture only: the Animate frames are left out. */
  animate?: boolean;
  /** Patchwork: the square being drawn is one of a sheet's, with the edges of the squares next to it shown around the paper. */
  patch?: { cols: number; rows: number; square: number; filled: readonly number[]; edges: Partial<Record<PatchSide, Drawing>> };
}

export interface DrawSurface {
  getDrawing(): Drawing;
  /** Updates the countdown ring and bar. */
  setTime(leftMs: number, totalMs: number): void;
  /** Disables Done (after handing in). */
  setBusy(busy: boolean): void;
  destroy(): void;
}

/* ---------------------------------------------------------------- tiny DOM helper */

type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | undefined)[]): HTMLElementTagNameMap[K] {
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


/** The "turn your phone upright" hint shows once per visit, not on every drawing. */
let turnHintShown = false;

/** A small plan of the sheet: which squares are drawn, and which one this is. */
function sheetMap(p: NonNullable<DrawSurfaceOptions["patch"]>): HTMLElement {
  const col = (p.square % p.cols) + 1;
  const row = Math.floor(p.square / p.cols) + 1;
  const map = h("div", { class: "pmap", role: "img", "aria-label": `Your square: row ${row} of ${p.rows}, column ${col} of ${p.cols}`, style: `--pc:${p.cols}` });
  for (let i = 0; i < p.cols * p.rows; i++) map.append(h("i", { class: i === p.square ? "me" : p.filled.includes(i) ? "on" : "" }));
  return map;
}

export function mountDrawSurface(host: HTMLElement, opts: DrawSurfaceOptions): DrawSurface {
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  const cleanup: (() => void)[] = [];
  let editColours = false;
  const syncers: ((s: EngineState) => void)[] = [];
  const onState = (fn: (s: EngineState) => void) => syncers.push(fn);
  const finish = (): void => opts.onDone();

  const app = h("div", { class: "app" });
  const root = h("div", { class: "dw" }, app);
  host.appendChild(root);

  const promptEl = h("div", { class: "prompt" }, opts.prompt);
  const labelEl = h("div", { class: "lbl" }, opts.label);
  const ringEl = h("div", { class: "ring", role: "timer", "aria-label": "Time left" });
  const barFill = h("div", { class: "fill" });
  const barText = h("span", {}, "");
  const barEl = h("div", { class: "bar" }, h("div", { class: "track" }, barFill), barText);
  const penPill = h("button", { class: "pill", type: "button", onclick: () => engine.setPenMode(!engine.state.penMode) });
  const doneBtn = h("button", { class: "done", type: "button", "aria-label": "Submit drawing", onclick: () => finish() }, "Done");
  const fsBtn = h("button", { class: "fsbtn", type: "button", "aria-label": "Full screen", title: "Full screen", onclick: () => void toggleFullscreen() });
  const syncFs = (): void => {
    fsBtn.replaceChildren(icon(isFullscreen() ? "fullscreenExit" : "fullscreen", 20));
    fsBtn.setAttribute("aria-label", isFullscreen() ? "Leave full screen" : "Full screen");
  };
  syncFs();
  cleanup.push(onFullscreenChange(syncFs));
  const header = h(
    "header",
    { class: "hdr" },
    opts.patch ? sheetMap(opts.patch) : null,
    h("div", { class: "titles" }, labelEl, promptEl),
    fullscreenSupported() ? fsBtn : null,
    penPill,
    ringEl,
    barEl,
    h("div", { class: "pcdone" }, doneBtn),
  );

  const mid = h("div", { class: "mid" });
  const rail = h("nav", { class: "rail", "aria-label": "Drawing tools" });
  const center = h("div", { class: "center" });
  const stageWrap = h("div", { class: "stagewrap" });
  const rrail = h("div", { class: "rrail", "aria-label": "Colours" });
  const pcpanel = h("aside", { class: "pcpanel" });
  mid.append(rail, center, rrail, pcpanel);
  center.append(stageWrap);
  app.append(header, mid);

  const edges = opts.patch ? PATCH_SIDES.flatMap((side) => (opts.patch!.edges[side] ? [{ side, drawing: opts.patch!.edges[side]! }] : [])) : [];
  // Room is kept only on the sides that have an edge to show (the strip and its small gap), so the paper stays as big as it can.
  const room = PATCH.edge + 0.015;
  const inset = Object.fromEntries(edges.map((e) => [e.side, room]));
  const engine = new DrawingEngine(stageWrap, { storage, margin: 0, inset });
  // Sideways on a phone the paper is as tall as the screen: edges to its left or right take their room from the side columns.
  root.style.setProperty("--peekx", String(edges.filter((e) => e.side === "left" || e.side === "right").length * room));
  if (edges.length > 0) {
    // A frame the size of the paper that follows it as it pans and zooms; each strip shows the near edge of the square on that side.
    const peek = h("div", { class: "peek", "aria-hidden": "true" });
    for (const e of edges) {
      const c = h("canvas");
      new ReplayRenderer(e.drawing, c, 512).renderAtDrawingTime(Number.POSITIVE_INFINITY);
      peek.append(h("div", { class: `peek-strip peek-${e.side}` }, c));
    }
    engine.paper.before(peek);
    const follow = (): void => {
      peek.style.width = engine.paper.style.width;
      peek.style.height = engine.paper.style.height;
      peek.style.transform = engine.paper.style.transform;
    };
    const watcher = new MutationObserver(follow);
    watcher.observe(engine.paper, { attributes: true, attributeFilter: ["style"] });
    follow();
    cleanup.push(() => watcher.disconnect());
  }
  // Phones, upright or sideways, get the full-screen layout: the canvas as big as the screen allows, the
  // prompt and timer in a slim bar, and the tools tucked away until the tools button opens them.
  const phoneQuery = window.matchMedia("(max-width: 699px), (max-height: 520px)");
  const landQuery = window.matchMedia("(orientation: landscape)");
  const applyLayout = (): void => {
    root.classList.toggle("phone", phoneQuery.matches);
    root.classList.toggle("land", landQuery.matches);
    placeFrames();
    engine.setAlign("center");
    engine.layout();
  };
  phoneQuery.addEventListener("change", applyLayout);
  landQuery.addEventListener("change", applyLayout);
  cleanup.push(() => {
    phoneQuery.removeEventListener("change", applyLayout);
    landQuery.removeEventListener("change", applyLayout);
  });
  cleanup.push(engine.bindKeyboard(window));

  /* ---------------------------------------------------------------- shared controls */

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

  const undoBtn = h("button", { class: "sq", type: "button", "aria-label": "Undo", onclick: () => engine.undo() }, icon("undo", 26));
  const redoBtn = h("button", { class: "sq", type: "button", "aria-label": "Redo", onclick: () => engine.redo() }, icon("redo", 26));
  const chipIcon = h("span", { style: "display:contents" });
  const chipName = h("span", { class: "name" }, "Pen");
  const chipDot = h("span", { class: "dot" });
  const chipPx = h("span", { class: "px" });
  const chipFrames = h("span", { class: "chipframes" });
  const chip = h("button", { class: "chip", type: "button", onclick: () => openSheet(false) }, chipIcon, chipName, chipDot, chipPx, chipFrames, h("span", { class: "chev" }, icon("chevronUp")));
  const phoneDone = h("button", { class: "done", type: "button", onclick: () => finish() }, "Done");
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

  const scrim = h("div", { class: "dscrim", onclick: () => closeSheet() });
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
  const sheetHead = h("div", { class: "sheethead" }, h("h2", {}, "Tools"), h("button", { class: "round", type: "button", "aria-label": "Close tools", onclick: () => closeSheet() }, icon("chevronDown")));
  const sheet = h(
    "div",
    { class: "dsheet", role: "dialog", "aria-label": "Tools" },
    h("div", { class: "grab" }),
    sheetHead,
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

  const pcfoot = h("div", { class: "pcfoot" }, h("span", { class: "hintpc" }, "Scroll to zoom · hold Space and drag to pan · [ ] size"));
  center.append(pcfoot);

  /* ---------------------------------------------------------------- state sync */

  function syncState(s: EngineState): void {
    for (const el of app.querySelectorAll<HTMLElement>("[data-tool]")) el.setAttribute("aria-pressed", String(el.dataset.tool === s.tool));
    for (const el of app.querySelectorAll<HTMLElement>("[data-eye]")) el.setAttribute("aria-pressed", String(s.tool === "eyedropper"));
    for (const el of app.querySelectorAll<HTMLElement>(".sw[data-hex]")) el.setAttribute("aria-pressed", String(el.dataset.hex === s.color));
    penPill.replaceChildren(icon("pen", 18), s.penMode ? "Pencil mode · fingers pan and zoom" : "Fingers draw · tap to use pencil mode");
    penPill.style.display = s.penMode || s.lastPointer === "pen" ? "" : "none";
    hint.innerHTML = s.penMode
      ? `Pencil mode: fingers pan and zoom · <b data-pen-off>let fingers draw</b>`
      : "Pinch to zoom · two-finger tap to undo · long-press undo to clear";
    for (const fn of syncers) fn(s);
  }
  hint.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).dataset.penOff !== undefined) engine.setPenMode(false);
  });
  engine.on(syncState);
  renderSwatches();

  /* ---------------------------------------------------------------- clear confirmation */

  const modal = h("div", { class: "modal", role: "dialog", "aria-modal": "true" });
  app.append(modal);
  function confirmClear(): void {
    modal.replaceChildren(
      h(
        "div",
        { class: "dcard" },
        h("h2", {}, "Clear the canvas?"),
        h("p", {}, "Everything on the canvas goes. You can still undo it."),
        h("div", { class: "actions" }, h("button", { class: "dbtn", type: "button", onclick: () => modal.classList.remove("open") }, "Cancel"), h("button", { class: "dbtn danger", type: "button", onclick: () => { engine.clear(); modal.classList.remove("open"); } }, "Clear")),
      ),
    );
    modal.classList.add("open");
  }
  const onKey = (e: KeyboardEvent): void => {
    if ((e.key === "Delete" || e.key === "Backspace") && !(e.target as HTMLElement).closest("input,textarea")) confirmClear();
    if (e.key === "Escape") {
      modal.classList.remove("open");
      closeSheet();
      popover.classList.remove("open");
    }
  };
  window.addEventListener("keydown", onKey);
  cleanup.push(() => window.removeEventListener("keydown", onKey));
  // Long-press on undo (phone) offers clear, since there's no room for a clear button.
  let pressTimer: ReturnType<typeof setTimeout> | null = null;
  undoBtn.addEventListener("pointerdown", () => (pressTimer = setTimeout(() => confirmClear(), 650)));
  undoBtn.addEventListener("pointerup", () => pressTimer && clearTimeout(pressTimer));
  undoBtn.addEventListener("pointerleave", () => pressTimer && clearTimeout(pressTimer));

  /* ---------------------------------------------------------------- toast */

  const toastEl = h("div", { class: "dtoast", role: "status" });
  app.append(toastEl);
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  function toast(msg: string, ms = 1600): void {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
  }
  cleanup.push(() => toastTimer && clearTimeout(toastTimer));
  engine.on((s) => {
    if (s.penMode && !sessionPenToastShown) {
      sessionPenToastShown = true;
      toast("Pencil detected: fingers now pan and zoom");
    }
  });
  let sessionPenToastShown = false;

  /* ---------------------------------------------------------------- animate: frames */

  // The frame being edited lives in the engine; the others are kept here. A new frame is either a copy of
  // the current one or a blank page; the previous frame shows faintly underneath ("onion skin") to line
  // things up.
  const frames: (Drawing | null)[] = [null];
  let cur = 0;
  const onion = h("canvas", { class: "onion", "aria-hidden": "true" });
  engine.paper.insertBefore(onion, engine.paper.lastChild);
  const framesBar = h("div", { class: "frames", role: "group", "aria-label": "Animation frames" });
  // On phones the frames live in the tools sheet (the screen is all canvas); elsewhere under the canvas.
  function placeFrames(): void {
    if (phoneQuery.matches) sheetHead.after(framesBar);
    else stageWrap.after(framesBar);
  }
  const player = h("canvas", { class: "flip", "aria-label": "Animation preview" });
  stageWrap.append(player);
  let playing: ReturnType<typeof setInterval> | null = null;

  const saveCurrent = (): void => {
    frames[cur] = engine.getDrawing();
  };
  const clone = (d: Drawing): Drawing => JSON.parse(JSON.stringify(d)) as Drawing;
  const finalImage = (d: Drawing, canvas: HTMLCanvasElement, size: number): void => {
    new ReplayRenderer(d, canvas, size).renderAtDrawingTime(Number.POSITIVE_INFINITY);
  };
  const showOnion = (): void => {
    const prev = cur > 0 ? frames[cur - 1] : null;
    onion.style.display = prev ? "block" : "none";
    if (prev) finalImage(prev, onion, 512);
  };
  const go = (i: number): void => {
    stopPreview();
    saveCurrent();
    cur = Math.max(0, Math.min(frames.length - 1, i));
    engine.load(frames[cur]!);
    showOnion();
    renderFrames();
  };
  const addFrame = (blank: boolean): void => {
    if (frames.length >= LIMITS.maxFrames) return;
    stopPreview();
    saveCurrent();
    const base = frames[cur]!;
    frames.splice(cur + 1, 0, blank ? { fv: 1, bg: base.bg, ops: [], dur: 0 } : clone(base));
    cur++;
    engine.load(frames[cur]!);
    showOnion();
    renderFrames();
    toast(blank ? `Frame ${cur + 1}: blank, with the last frame faintly underneath` : `Frame ${cur + 1}: a copy, change something`);
  };
  const deleteFrame = (): void => {
    if (frames.length < 2) return;
    stopPreview();
    frames.splice(cur, 1);
    cur = Math.min(cur, frames.length - 1);
    engine.load(frames[cur]!);
    showOnion();
    renderFrames();
  };
  function stopPreview(): void {
    if (playing) clearInterval(playing);
    playing = null;
    player.classList.remove("on");
    renderFrames();
  }
  const togglePreview = (): void => {
    if (playing) return stopPreview();
    saveCurrent();
    const images = frames.map((d) => {
      const c = document.createElement("canvas");
      finalImage(d!, c, 512);
      return c;
    });
    player.width = 512;
    player.height = 512;
    const ctx = player.getContext("2d")!;
    let i = 0;
    const show = () => ctx.drawImage(images[i++ % images.length]!, 0, 0);
    show();
    player.classList.add("on");
    // On a phone the tools sheet covers the paper: close it so the preview is seen (tap the picture to stop).
    if (root.classList.contains("phone")) closeSheet();
    playing = setInterval(show, FRAME_MS);
    renderFrames();
  };
  player.addEventListener("click", () => stopPreview());
  cleanup.push(() => playing && clearInterval(playing));

  const thumbs: HTMLCanvasElement[] = [];
  function renderFrames(): void {
    thumbs.length = 0;
    if (frames.length < 2) {
      chipFrames.textContent = "";
      framesBar.replaceChildren(
        h("span", { class: "flabel" }, icon("frames", 18), "Animate:"),
        h("button", { class: "fbtn wide", type: "button", title: "Add a second frame that starts as a copy of this one", onclick: () => addFrame(false) }, icon("copy", 18), "Copy frame"),
        h("button", { class: "fbtn wide", type: "button", title: "Add a second frame that starts blank", onclick: () => addFrame(true) }, icon("plus", 18), "Blank frame"),
      );
      return;
    }
    const strip = h("div", { class: "fstrip" });
    frames.forEach((d, i) => {
      const c = h("canvas", { class: "fthumb-img" });
      c.width = 96;
      c.height = 96;
      if (i === cur) thumbs.push(c);
      else if (d) finalImage(d, c, 96);
      strip.append(h("button", { class: "fthumb", type: "button", "aria-label": `Frame ${i + 1}`, "aria-pressed": String(i === cur), onclick: () => go(i) }, c, h("span", {}, String(i + 1))));
    });
    framesBar.replaceChildren(
      strip,
      h("button", { class: "fbtn", type: "button", "aria-label": "Add a frame (copy of this one)", title: "Copy frame", disabled: frames.length >= LIMITS.maxFrames, onclick: () => addFrame(false) }, icon("copy", 18)),
      h("button", { class: "fbtn", type: "button", "aria-label": "Add a blank frame", title: "Blank frame", disabled: frames.length >= LIMITS.maxFrames, onclick: () => addFrame(true) }, icon("plus", 20)),
      h("button", { class: "fbtn", type: "button", "aria-label": playing ? "Stop preview" : "Play animation", onclick: () => togglePreview() }, icon(playing ? "pause" : "play", 18)),
      h("button", { class: "fbtn", type: "button", "aria-label": `Delete frame ${cur + 1}`, onclick: () => deleteFrame() }, icon("trash", 18)),
    );
    chipFrames.textContent = `${cur + 1}/${frames.length}`;
    updateThumb();
  }
  function updateThumb(): void {
    const c = thumbs[0];
    if (!c) return;
    const ctx = c.getContext("2d");
    if (ctx) ctx.drawImage(engine.snapshot(96), 0, 0);
  }
  engine.on(() => {
    if (frames.length > 1) updateThumb();
  });
  renderFrames();
  if (opts.animate === false) framesBar.style.display = "none";
  applyLayout();
  // Sideways, a phone's paper is only as tall as the screen less the browser's bars. Say so once when upright would be clearly bigger.
  const hintTimer = setTimeout(() => {
    if (turnHintShown || !root.classList.contains("phone") || !landQuery.matches) return;
    if (engine.paper.getBoundingClientRect().width >= Math.min(window.screen.width, window.screen.height) * 0.85) return;
    turnHintShown = true;
    toast("Turn your phone upright for a bigger canvas", 4000);
  }, 800);
  cleanup.push(() => clearTimeout(hintTimer));

  return {
    getDrawing: () => {
      if (frames.length < 2) return engine.getDrawing();
      saveCurrent();
      return combineFrames(frames.map((d) => d!));
    },
    setTime(leftMs: number, totalMs: number) {
      const left = Math.max(0, leftMs);
      const sec = Math.ceil(left / 1000);
      const label = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
      const frac = totalMs > 0 ? left / totalMs : 0;
      ringEl.innerHTML = `${timerRingSvg(frac)}<span>${label}</span>`;
      barFill.style.width = `${Math.min(1, frac) * 100}%`;
      barText.textContent = label;
      const low = sec <= 10;
      ringEl.classList.toggle("low", low);
      barEl.classList.toggle("low", low);
      ringEl.setAttribute("aria-label", `${sec} seconds left`);
    },
    setBusy(busy: boolean) {
      doneBtn.disabled = busy;
      phoneDone.disabled = busy;
    },
    destroy() {
      for (const fn of cleanup) fn();
      if (pressTimer) clearTimeout(pressTimer);
      engine.destroy();
      root.remove();
    },
  };
}
