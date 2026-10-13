import { layout } from "@dtg/ui";

const T = layout.tabletMin;
const P = layout.pcMin;

/**
 * The drawing screen's styles (phone bottom sheet, tablet rails, PC panels), from the drawing lab.
 * Written unscoped, as in the lab, then every selector is prefixed with `.dw` by `scopeCss` so they
 * never collide with the rest of the client. Classes the client also uses for something else (sheet, scrim,
 * toast, card, btn) are renamed with a `d` in front, since the client's own rules would otherwise leak in.
 */
const raw = `
*{box-sizing:border-box}
button{font:inherit;color:inherit}
button:focus-visible,input:focus-visible{outline:2px solid var(--c-accent);outline-offset:2px}
svg{flex-shrink:0}
.lbl{font-size:11px;color:var(--c-text-muted);letter-spacing:.06em;text-transform:uppercase}
.app{position:absolute;inset:0;padding-top:env(safe-area-inset-top,0px);display:grid;grid-template-rows:auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr)}
/* header */
.hdr{display:flex;align-items:center;gap:14px;padding:14px 16px 10px}
.hdr .titles{flex:1;min-width:0}
.hdr .prompt{font-size:22px;font-weight:700;line-height:1.2;margin-top:4px;overflow-wrap:anywhere}
.ring{position:relative;width:52px;height:52px;display:grid;place-items:center}
.ring svg{position:absolute;inset:0}
.ring span{font-size:14px;font-weight:600;position:relative}
.bar{display:none;align-items:center;gap:10px}
.bar .track{width:180px;height:6px;border-radius:3px;background:var(--c-line);overflow:hidden}
.bar .fill{height:100%;background:var(--c-accent)}
.bar span{font-size:15px;font-weight:600;min-width:40px}
.done{height:48px;padding:0 26px;border:0;border-radius:var(--r-md);background:var(--c-accent);color:var(--c-on-accent);font-size:16px;font-weight:700;cursor:pointer}
.done:hover{background:var(--c-accent-hover)}
.pill{display:none;align-items:center;gap:8px;height:40px;padding:0 16px;border-radius:999px;border:1px solid var(--c-control);background:var(--c-raised);font-size:14px;cursor:pointer;white-space:nowrap}
.pill svg{color:var(--c-accent)}
/* middle */
.mid{position:relative;display:grid;grid-template-columns:1fr;min-height:0}
.center{position:relative;display:flex;flex-direction:column;min-height:0;min-width:0}
.stagewrap{position:relative;flex:0 1 auto;aspect-ratio:1;min-height:0;margin:0 16px}
.zoompill{position:absolute;right:12px;bottom:12px;display:flex;align-items:center;gap:4px;padding:6px;border-radius:999px;background:rgba(44,46,52,.92);backdrop-filter:blur(6px);z-index:5}
.zoompill .pct{min-width:56px;text-align:center;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
.zoompill .sep{width:1px;height:22px;background:var(--c-control);margin:0 4px}
.ib{width:40px;height:40px;border:0;border-radius:999px;background:transparent;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.ib:hover{background:rgba(255,255,255,.06)}
.ib:disabled{opacity:.35;cursor:default}
.hint{font-size:13px;color:var(--c-text-muted);padding:10px 16px 0;min-height:30px}
.hint b{color:var(--c-accent);font-weight:600;cursor:pointer}
.swrow{display:flex;gap:10px;padding:10px 16px 6px;align-items:center;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
.sw{width:40px;height:40px;border-radius:50%;border:2px solid var(--c-control);padding:0;cursor:pointer;flex-shrink:0;position:relative}
.sw[aria-pressed=true]{box-shadow:0 0 0 3px var(--c-bg),0 0 0 5px var(--c-accent);border-color:transparent}
.sw.small{width:34px;height:34px}
.sw.edit::after{content:"×";position:absolute;inset:0;display:grid;place-items:center;font-size:20px;color:#fff;background:rgba(0,0,0,.45);border-radius:50%}
.addsw{width:40px;height:40px;border-radius:50%;border:1px dashed var(--c-control-border);background:var(--c-raised);display:grid;place-items:center;cursor:pointer;flex-shrink:0;padding:0}
.rainbow{background:conic-gradient(#f44,#fb3,#ee4,#4d6,#4cf,#46f,#b4f,#f4b,#f44)!important;border-color:var(--c-control)!important}
/* bottom bar (phone) */
.bottom{display:flex;align-items:center;gap:10px;padding:12px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--c-line)}
.sq{width:46px;height:56px;border:0;border-radius:var(--r-md);background:var(--c-raised);display:grid;place-items:center;cursor:pointer;flex-shrink:0}
.sq:disabled{opacity:.35}
.chip{flex:1;min-width:0;height:56px;display:flex;align-items:center;gap:10px;padding:0 12px;border-radius:var(--r-lg);border:1px solid var(--c-control);background:transparent;cursor:pointer;text-align:left}
.chip svg.t{color:var(--c-accent)}
.chip .name{font-size:16px;font-weight:600}
.chip .dot{width:24px;height:24px;flex-shrink:0;border-radius:50%;border:2px solid var(--c-text-muted)}
.chip .px{flex-shrink:0;font-size:13px;color:var(--c-text-muted);line-height:1.1;text-align:center}
.chip .chev{margin-left:auto;color:var(--c-text-muted)}
.bottom .done{height:56px;padding:0 20px}
@media (max-width:379px){.chip .chev,.chip .name{display:none}}
/* bottom sheet (phone) */
.dscrim{position:absolute;inset:0;background:rgba(0,0,0,.5);z-index:20;opacity:0;pointer-events:none;transition:opacity .2s}
.dscrim.open{opacity:1;pointer-events:auto}
.dsheet{position:absolute;left:0;right:0;bottom:0;max-height:88%;overflow-y:auto;background:var(--c-raised);border-radius:28px 28px 0 0;padding:10px 16px calc(20px + env(safe-area-inset-bottom));z-index:21;transform:translateY(105%);transition:transform .22s ease}
.dsheet.open{transform:none}
.grab{width:40px;height:5px;border-radius:3px;background:var(--c-control-border);margin:2px auto 12px}
.sheethead{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}
.sheethead h2{margin:0;font-size:22px}
.round{width:48px;height:48px;border-radius:50%;border:0;background:var(--c-line);display:grid;place-items:center;cursor:pointer}
.toolgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.tool{height:84px;border-radius:var(--r-lg);border:1px solid var(--c-control);background:#24262b;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-size:14px;cursor:pointer;padding:0}
.tool[aria-pressed=true]{background:rgba(255,122,69,.16);box-shadow:0 0 0 2px var(--c-accent) inset;border-color:transparent}
.tool[aria-pressed=true] svg{color:var(--c-accent)}
.seg{display:flex;gap:6px;margin-top:12px;padding:4px;border-radius:12px;background:var(--c-bg)}
.seg button{flex:1;height:36px;border:0;border-radius:9px;background:transparent;font-size:13px;cursor:pointer;color:var(--c-text-muted)}
.seg button[aria-pressed=true]{background:var(--c-control);color:var(--c-text)}
.sliders{display:grid;grid-template-columns:1fr auto;gap:16px;align-items:center;margin-top:20px}
.slider{display:flex;flex-direction:column;gap:10px;margin-bottom:14px}
.slider .row{display:flex;justify-content:space-between;font-size:14px}
input[type=range]{width:100%;accent-color:var(--c-accent);margin:0;height:28px}
.preview{width:152px;height:152px;border-radius:var(--r-lg);background:#fff;display:block}
.preview.wide{width:100%;height:78px}
.colhead{display:flex;justify-content:space-between;align-items:center;margin:10px 0 12px}
.link{background:none;border:0;color:var(--c-accent);text-decoration:underline;font-size:14px;font-weight:600;cursor:pointer;padding:0}
.swgrid{display:flex;flex-wrap:wrap;gap:10px}
.recentrow{display:flex;align-items:center;gap:10px;margin-top:16px}
.recentrow .lbl{margin-right:8px}
.recentrow .spacer{flex:1}
.sqbtn{width:64px;height:64px;border-radius:var(--r-lg);border:0;background:var(--c-line);display:grid;place-items:center;cursor:pointer;flex-shrink:0}
.sqbtn[aria-pressed=true]{box-shadow:0 0 0 2px var(--c-accent) inset;color:var(--c-accent)}
/* colour picker */
.picker{display:none;flex-direction:column;gap:12px;margin-top:16px}
.picker.open{display:flex}
.sv{position:relative;width:100%;aspect-ratio:1.6;border-radius:var(--r-md);touch-action:none;cursor:crosshair;overflow:hidden}
.sv .knob,.hue .knob{position:absolute;width:22px;height:22px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.4);transform:translate(-50%,-50%);pointer-events:none}
.hue{position:relative;height:14px;border-radius:7px;background:linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00);touch-action:none;cursor:pointer;margin:6px 0}
.hue .knob{top:50%}
.hexrow{display:flex;align-items:center;gap:10px}
.hexrow input{flex:1;min-width:0;height:44px;border-radius:10px;border:1px solid var(--c-control);background:var(--c-bg);color:var(--c-text);padding:0 12px;font:inherit;font-size:15px}
/* tablet & pc rails */
.rail,.rrail{display:none}
.toolrow{height:44px;width:100%;border:0;border-radius:12px;background:transparent;display:flex;align-items:center;gap:12px;padding:0 12px;font-size:14px;font-weight:500;cursor:pointer;text-align:left}
.toolrow[aria-pressed=true]{background:rgba(255,122,69,.16);box-shadow:0 0 0 1.5px var(--c-accent) inset}
.toolrow[aria-pressed=true] svg{color:var(--c-accent)}
.toolrow:disabled{opacity:.35;cursor:default}
.toolrow.danger{color:var(--c-danger)}
.key{margin-left:auto;min-width:22px;height:22px;border-radius:6px;border:1px solid var(--c-control-border);color:var(--c-text-muted);font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:0 5px}
.railbtn{width:64px;height:64px;border-radius:16px;border:0;background:transparent;display:grid;place-items:center;cursor:pointer}
.railbtn[aria-pressed=true]{background:rgba(255,122,69,.16);box-shadow:0 0 0 2px var(--c-accent) inset;color:var(--c-accent)}
.railbtn:disabled{opacity:.35}
.divider{height:1px;background:var(--c-line);margin:12px 0;align-self:stretch}
.popover{display:none;position:absolute;left:12px;top:12px;width:330px;padding:16px 20px;border-radius:20px;background:#1e1f23;border:1px solid var(--c-control);z-index:12;box-shadow:0 10px 30px rgba(0,0,0,.4)}
.popover.open{display:block}
.popover h3{margin:0 0 10px;font-size:16px;display:flex;justify-content:space-between;align-items:center}
.popover h3 small{font-size:11px;color:var(--c-text-muted);letter-spacing:.06em;font-weight:500}
.pcpanel{display:none}
/* modal + replay */
.modal{position:absolute;inset:0;background:rgba(0,0,0,.6);display:none;place-items:center;z-index:40;padding:16px}
.modal.open{display:grid}
.dcard{width:min(420px,100%);background:var(--c-raised);border-radius:20px;padding:22px;border:1px solid var(--c-control)}
.dcard h2{margin:0 0 8px;font-size:20px}
.dcard p{margin:0 0 18px;color:var(--c-text-muted);font-size:14px;line-height:1.5}
.actions{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap}
.dbtn{height:44px;padding:0 18px;border-radius:12px;border:1px solid var(--c-control);background:transparent;font-weight:600;cursor:pointer}
.dbtn.primary{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-on-accent)}
.dbtn.danger{background:#d93b3b;border-color:#d93b3b;color:#fff}
.replay{position:absolute;inset:0;background:var(--c-bg);z-index:30;display:none;flex-direction:column;align-items:center;padding:16px;gap:14px;overflow-y:auto}
.replay.open{display:flex}
.replay canvas{width:min(100%,62vh,720px);aspect-ratio:1;border-radius:16px;background:#fff;display:block}
.replay .controls{display:flex;align-items:center;gap:12px;width:min(100%,720px)}
.replay .controls input{flex:1}
.replay .stats{font-size:13px;color:var(--c-text-muted);text-align:center;line-height:1.6}
.replay h2{margin:4px 0 0;font-size:20px;text-align:center}
.dtoast{position:absolute;left:50%;top:84px;transform:translateX(-50%);background:var(--c-raised);border:1px solid var(--c-control);padding:10px 16px;border-radius:999px;font-size:14px;z-index:50;opacity:0;transition:opacity .2s;pointer-events:none}
.dtoast.show{opacity:1}

/* ---------- tablet ---------- */
@media (min-width:${T}px){
  .hdr{padding:18px 24px;border-bottom:1px solid var(--c-line)}
  .hdr .prompt{font-size:26px}
  .pill{display:inline-flex}
  .mid{grid-template-columns:96px 1fr 96px}
  .rail{display:flex;flex-direction:column;align-items:center;gap:6px;padding:18px 0;border-right:1px solid var(--c-line);overflow-y:auto}
  .rrail{display:flex;flex-direction:column;align-items:center;gap:12px;padding:18px 0;border-left:1px solid var(--c-line);overflow-y:auto}
  .rrail .sw{width:44px;height:44px}
  .rrail .sw.small{width:38px;height:38px}
  .stagewrap{margin:20px;flex:1;aspect-ratio:auto}
  .zoompill{left:50%;right:auto;transform:translateX(-50%);bottom:4px}
  .swrow,.hint,.bottom{display:none}
  .dsheet{left:auto;right:auto;width:420px;left:50%;margin-left:-210px;border-radius:28px 28px 0 0}
}

/* ---------- PC ---------- */
@media (min-width:${P}px) and (pointer:fine),(min-width:1500px){
  .hdr{padding:0 20px;height:64px}
  .hdr .titles{display:flex;align-items:baseline;gap:14px}
  .hdr .prompt{font-size:20px;margin:0}
  .ring{display:none}
  .bar{display:flex}
  .pill{display:none}
  .done{height:44px;font-size:15px}
  .mid{grid-template-columns:220px 1fr 300px}
  .rail{align-items:stretch;padding:16px 12px;background:var(--c-panel)}
  .rail .railbtn,.rail>.divider{display:none}
  .rail .pcrows{display:flex}
  .rrail{display:none}
  .pcpanel{display:flex;flex-direction:column;gap:6px;padding:20px 22px;background:var(--c-panel);border-left:1px solid var(--c-line);overflow-y:auto}
  .pcpanel .picker{display:flex;margin-top:4px}
  .stagewrap{margin:28px 28px 8px}
  .stagewrap>.zoompill{display:none}
  .pcfoot .zoompill{position:static;transform:none}
  .pcfoot{display:flex!important;align-items:center;gap:20px;padding:0 0 18px;justify-content:center}
  .pcfoot .hintpc{font-size:13px;color:var(--c-text-muted)}
  .popover{display:none!important}
}
.pcrows{display:none;flex-direction:column;gap:2px}
.pcdone{display:none!important}
@media (min-width:${T}px){.pcdone{display:contents!important}}
.pcfoot{display:none}
`;

/** Prefixes every selector in a stylesheet with `root` (one level of @media nesting is enough here). */
export function scopeCss(input: string, root: string): string {
  const css = input.replace(/\/\*[\s\S]*?\*\//g, "");
  let out = "";
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) break;
    const head = css.slice(i, open).trim();
    if (head.startsWith("@")) {
      // Find the block's matching close brace.
      let depth = 1;
      let j = open + 1;
      while (j < css.length && depth > 0) {
        if (css[j] === "{") depth++;
        else if (css[j] === "}") depth--;
        j++;
      }
      out += `${head}{${scopeCss(css.slice(open + 1, j - 1), root)}}\n`;
      i = j;
      continue;
    }
    const close = css.indexOf("}", open);
    const sel = head
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => (s === "*" ? `${root} *` : `${root} ${s}`))
      .join(",");
    out += `${sel}{${css.slice(open + 1, close)}}\n`;
    i = close + 1;
  }
  return out;
}

export const drawCss = `.dw{position:fixed;left:0;right:0;top:0;height:100vh;height:100dvh;z-index:20;background:var(--c-bg);color:var(--c-text);font-family:var(--font);overscroll-behavior:none;touch-action:manipulation}
${scopeCss(raw, ".dw")}
.dw .hdr .lbl b{color:var(--c-accent);font-weight:700}
.dw .ring.low span,.dw .bar.low span{color:var(--c-danger)}
.dw .done[disabled]{opacity:.6}
.dw .fsbtn{width:40px;height:40px;flex-shrink:0;border-radius:999px;border:1px solid var(--c-control);background:transparent;display:grid;place-items:center;color:var(--c-text-muted);cursor:pointer;padding:0}
.dw .onion{position:absolute;inset:0;width:100%;height:100%;display:none;pointer-events:none;opacity:.28;mix-blend-mode:multiply}
.dw .flip{position:absolute;inset:0;margin:auto;width:auto;height:100%;max-width:100%;aspect-ratio:1;display:none;background:#fff;border-radius:16px;z-index:8;cursor:pointer}
.dw .flip.on{display:block}
.dw .frames{display:flex;align-items:center;gap:8px;padding:8px 16px 0;min-height:52px}
.dw .fstrip{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;flex:0 1 auto;min-width:0}
.dw .fthumb{position:relative;width:44px;height:44px;flex-shrink:0;padding:0;border-radius:8px;border:2px solid var(--c-control);background:#fff;overflow:hidden;cursor:pointer}
.dw .fthumb[aria-pressed=true]{border-color:var(--c-accent);box-shadow:0 0 0 2px var(--c-accent)}
.dw .fthumb-img{width:100%;height:100%;display:block}
.dw .fthumb span{position:absolute;right:2px;bottom:1px;font-size:10px;font-weight:700;color:#111214;background:rgba(255,255,255,.8);border-radius:4px;padding:0 3px}
.dw .fbtn{height:44px;min-width:44px;padding:0 10px;border-radius:12px;border:1px solid var(--c-control);background:var(--c-raised);display:inline-flex;align-items:center;justify-content:center;gap:8px;font-size:14px;font-weight:600;cursor:pointer;flex-shrink:0}
.dw .fbtn:disabled{opacity:.35;cursor:default}
.dw .fbtn.wide{padding:0 14px}
@media (min-width:${T}px){.dw .frames{justify-content:center;padding:4px 20px 10px}}
.dw .pmap{display:grid;grid-template-columns:repeat(var(--pc),12px);gap:2px;flex-shrink:0}
.dw .pmap i{display:block;aspect-ratio:1;border-radius:3px;border:1.5px solid var(--c-control)}
.dw .pmap i.on{background:var(--c-control)}
.dw .pmap i.me{background:var(--c-accent);border-color:var(--c-accent)}
.dw .peek{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none}
.dw .peek-strip{position:absolute;overflow:hidden;opacity:.85}
.dw .peek-strip canvas{position:absolute;aspect-ratio:1;display:block}
.dw .peek-strip.peek-top,.dw .peek-strip.peek-bottom{left:0;width:100%;height:14%}
.dw .peek-strip.peek-left,.dw .peek-strip.peek-right{top:0;height:100%;width:14%}
.dw .peek-strip.peek-top{bottom:calc(100% + 3px);border-radius:10px 10px 0 0}
.dw .peek-strip.peek-bottom{top:calc(100% + 3px);border-radius:0 0 10px 10px}
.dw .peek-strip.peek-left{right:calc(100% + 3px);border-radius:10px 0 0 10px}
.dw .peek-strip.peek-right{left:calc(100% + 3px);border-radius:0 10px 10px 0}
.dw .peek-strip.peek-top canvas{left:0;bottom:0;width:100%}
.dw .peek-strip.peek-bottom canvas{left:0;top:0;width:100%}
.dw .peek-strip.peek-left canvas{right:0;top:0;height:100%}
.dw .peek-strip.peek-right canvas{left:0;top:0;height:100%}
.dw .flabel{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:var(--c-text-muted)}
.dw .chipframes{flex-shrink:0;font-size:12px;font-weight:700;color:var(--c-accent)}
.dw .chipframes:empty{display:none}

/* ---------- phones, upright or sideways: the canvas fills the screen; tools open from the tools button ---------- */
.dw.phone{--hdr:62px;--bar:72px}
.dw.phone .app{display:block}
.dw.phone .mid{position:absolute;inset:0;display:block}
.dw.phone .center{position:absolute;inset:0;display:block}
.dw.phone .rail,.dw.phone .rrail,.dw.phone .pcpanel,.dw.phone .pill,.dw.phone .pcfoot,.dw.phone .popover,.dw.phone .swrow,.dw.phone .hint,.dw.phone .bar,.dw.phone .pcdone{display:none!important}
.dw.phone .stagewrap{position:absolute;margin:0;aspect-ratio:auto;left:max(6px,env(safe-area-inset-left));right:max(6px,env(safe-area-inset-right));top:calc(var(--hdr) + env(safe-area-inset-top));bottom:calc(var(--bar) + env(safe-area-inset-bottom))}
.dw.phone .hdr{position:absolute;left:0;right:0;top:0;z-index:6;display:flex;align-items:center;gap:10px;height:auto;padding:calc(6px + env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) 6px max(12px,env(safe-area-inset-left));border:0;background:transparent}
.dw.phone .hdr .titles{display:block;min-width:0}
.dw.phone .hdr .lbl{font-size:10px}
.dw.phone .hdr .prompt{font-size:18px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dw.phone .ring{display:grid;width:44px;height:44px;flex-shrink:0}
.dw.phone .ring svg{width:44px;height:44px}
.dw.phone .ring span{font-size:12px}
.dw.phone .fsbtn{width:36px;height:36px}
.dw.phone .bottom{position:absolute;left:0;right:0;bottom:0;z-index:6;display:flex;align-items:center;gap:8px;padding:8px max(12px,env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));border:0;background:transparent}
.dw.phone .bottom .sq{width:46px;height:52px}
.dw.phone .bottom .chip{height:52px}
.dw.phone .bottom .done{height:52px;padding:0 18px}
.dw.phone .dsheet{left:0;right:0;width:auto;margin:0;max-height:92%}
.dw.phone .frames{padding:0 0 14px;flex-wrap:wrap;justify-content:flex-start}
.dw.phone .toast,.dw.phone .dtoast{top:calc(var(--hdr) + 8px + env(safe-area-inset-top))}
/* Sideways: prompt and timer down the left, tools down the right, the canvas full height in between. */
.dw.phone.land{--side:clamp(132px,calc((100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 100dvh * (1 + var(--peekx,0))) / 2),240px)}
.dw.phone.land .stagewrap{top:max(4px,env(safe-area-inset-top));bottom:max(4px,env(safe-area-inset-bottom));left:calc(var(--side) + env(safe-area-inset-left));right:calc(var(--side) + env(safe-area-inset-right))}
.dw.phone.land .hdr{right:auto;bottom:0;width:calc(var(--side) + env(safe-area-inset-left));flex-direction:column;align-items:flex-start;justify-content:flex-start;padding:max(10px,env(safe-area-inset-top)) 10px 10px max(10px,env(safe-area-inset-left))}
.dw.phone.land .hdr .titles{width:100%}
.dw.phone.land .hdr .prompt{white-space:normal;font-size:16px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical}
.dw.phone.land .bottom{left:auto;top:0;width:calc(var(--side) + env(safe-area-inset-right));display:grid;grid-template-columns:1fr 1fr;align-content:center;gap:8px;padding:10px max(10px,env(safe-area-inset-right)) 10px 10px}
.dw.phone.land .bottom .sq{width:100%}
.dw.phone.land .bottom .chip,.dw.phone.land .bottom .done{grid-column:1 / -1;width:100%}
.dw.phone.land .bottom .chip .name,.dw.phone.land .bottom .chip .chev{display:none}
.dw.phone.land .dsheet{left:auto;right:0;top:0;bottom:0;width:min(400px,70vw);max-height:none;border-radius:24px 0 0 24px;transform:translateX(105%)}
.dw.phone.land .dsheet.open{transform:none}`;
