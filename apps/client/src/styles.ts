import { tokensCss } from "@dtg/ui";
import { drawCss } from "./draw/draw-styles.js";

/**
 * Styles for every client screen. Colours, radii and spacing are the shared tokens (CSS variables);
 * the big-screen view sizes everything with clamp() so one layout reads from a laptop to a 4K TV.
 */
export const css = `${tokensCss()}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%;background:var(--c-bg);color:var(--c-text);font-family:var(--font);-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%}
body{overscroll-behavior-y:none}
html{touch-action:manipulation}
h1,h2,p{margin:0}
button,input,textarea{font:inherit;color:inherit}
button{cursor:pointer}
button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid var(--c-accent);outline-offset:2px}
.sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.icon{flex-shrink:0;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.lbl{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--c-text-muted);font-weight:600}
.muted{color:var(--c-text-muted);line-height:1.5}
.small{font-size:13px}
.error{color:var(--c-danger)}

/* layout */
.page{min-height:100dvh;padding:max(20px,env(safe-area-inset-top)) 20px max(20px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center}
.page.center{justify-content:center}
.shell{width:100%;max-width:460px;display:flex;flex-direction:column;gap:16px}
.shell.wide{max-width:820px}
.shell.card{margin-top:min(10vh,80px)}
.stack{display:flex;flex-direction:column;gap:10px}
.row{display:flex;gap:10px;align-items:center}
.card{background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-lg);padding:20px;display:flex;flex-direction:column;gap:12px}
.card-title{font-size:18px;font-weight:700}
.card-title.large{font-size:22px}

/* brand */
.brand{display:flex;gap:12px;align-items:center;margin-top:8px}
.mark{width:48px;height:48px;border-radius:14px;background:var(--c-accent);color:var(--c-on-accent);display:grid;place-items:center}
.title{font-size:28px;font-weight:800;letter-spacing:-.02em}
.tagline{color:var(--c-text-muted);line-height:1.5}

/* controls */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:52px;padding:0 20px;border-radius:var(--r-md);border:1px solid transparent;font-weight:700;font-size:16px;white-space:nowrap}
.btn.primary{background:var(--c-accent);color:var(--c-on-accent)}
.btn.primary:hover:not(:disabled){background:var(--c-accent-hover)}
.btn.ghost{background:transparent;border-color:var(--c-control-border)}
.btn.ghost:hover:not(:disabled){background:rgba(255,255,255,.05)}
.btn:disabled{opacity:.4;cursor:default}
.btn.compact{height:40px;padding:0 14px;font-size:14px}
.btn.big{height:60px;font-size:18px;width:100%}
.btn.grow{flex:1}
.linkish{background:none;border:0;padding:8px;color:var(--c-text-muted);font-size:14px;text-decoration:underline;text-underline-offset:3px;display:inline-flex;align-items:center;gap:6px}
.linkish.centered{align-self:center}
.linkish.armed{color:var(--c-danger);font-weight:700}
.icon-btn{width:40px;height:40px;border-radius:999px;border:0;background:transparent;display:grid;place-items:center}
.icon-btn:hover{background:rgba(255,255,255,.06)}
.input{width:100%;height:56px;padding:0 16px;border-radius:var(--r-md);border:1px solid var(--c-control-border);background:var(--c-bg-deep);font-size:18px}
.input.compact{height:40px;font-size:14px;padding:0 12px;flex:1;min-width:0}
.input[aria-invalid=true]{border-color:var(--c-danger)}
.code-input{height:72px;font-size:34px;font-weight:700;letter-spacing:.4em;text-align:center;padding-left:calc(16px + .4em);text-transform:uppercase}
.code-input::placeholder{color:var(--c-control)}
.spinner{display:inline-block;flex-shrink:0;width:14px;height:14px;border-radius:50%;border:2px solid var(--c-control);border-top-color:var(--c-accent);animation:spin .8s linear infinite}
.spinner.large{width:36px;height:36px;border-width:3px}
@keyframes spin{to{transform:rotate(360deg)}}

/* messages and feedback */
.message{display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;max-width:420px}
.message-title{font-size:24px;font-weight:700}
.phase-line{font-size:20px;font-weight:600;color:var(--c-accent)}
.banner{position:fixed;top:0;left:0;right:0;z-index:30;padding:calc(8px + env(safe-area-inset-top)) 16px 8px;background:var(--c-accent);color:var(--c-on-accent);font-size:13px;font-weight:700;display:flex;gap:8px;align-items:center;justify-content:center}
.banner .spinner{border-color:rgba(17,18,20,.3);border-top-color:var(--c-on-accent)}
.toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(24px + env(safe-area-inset-bottom));z-index:40;max-width:min(92vw,420px);background:var(--c-raised);border:1px solid var(--c-control-border);border-radius:var(--r-md);padding:12px 14px;display:flex;gap:12px;align-items:center;box-shadow:0 8px 30px rgba(0,0,0,.5);font-size:14px}
.toast-x{background:none;border:0;font-size:22px;line-height:1;padding:0 4px;color:var(--c-text-muted)}
.address-fix{display:flex;flex-direction:column;gap:8px;padding:14px;border:1px dashed var(--c-accent);border-radius:var(--r-md);background:var(--c-accent-soft);width:100%;max-width:460px}
.address-note{text-align:center}

/* avatars and players */
.avatar{display:grid;place-items:center;border-radius:50%;font-weight:800;object-fit:cover;flex-shrink:0}
.tags{display:flex;flex-wrap:wrap;gap:6px}
.tag{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 8px;border-radius:999px;background:var(--c-raised);color:var(--c-text-muted);border:1px solid var(--c-control)}
.tag.host{background:var(--c-accent-soft);color:var(--c-accent);border-color:transparent}
.tag.you{color:var(--c-text);border-color:var(--c-control-border)}
@keyframes pop{from{opacity:0;transform:scale(.96) translateY(6px)}to{opacity:1;transform:none}}

/* phone lobby */
.lobby{align-items:stretch;max-width:560px;margin:0 auto;width:100%;gap:20px}
.lobby-head{display:flex;justify-content:space-between;align-items:flex-end;gap:10px}
.room-code{font-size:44px;font-weight:800;letter-spacing:.18em;line-height:1.05;color:var(--c-accent);margin-top:4px}
.section-lbl{margin-bottom:10px}
.roster-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.player-row{display:flex;align-items:center;gap:12px;padding:10px 12px;min-height:64px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-md);animation:pop .3s ease-out}
.player-row.offline{border-style:dashed}
.player-row.offline .player-name{color:var(--c-text-muted)}
.player-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.player-name{font-size:17px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kick{background:none;border:1px solid var(--c-control);border-radius:999px;color:var(--c-text-muted);font-size:13px;padding:6px 12px;min-height:36px}
.kick.armed{background:var(--c-danger);border-color:var(--c-danger);color:var(--c-on-accent);font-weight:700}
.chips{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.chip-label{font-size:13px;color:var(--c-text-muted);padding:6px 10px;border:1px solid var(--c-line);border-radius:999px}
.lobby-foot{position:sticky;bottom:0;margin-top:auto;padding:20px 0 calc(4px + env(safe-area-inset-bottom));background:linear-gradient(to top,var(--c-bg) 70%,transparent);display:flex;flex-direction:column;gap:6px;align-items:stretch}
.foot-note{text-align:center;min-height:19px}
.waiting{display:flex;align-items:center;justify-content:center;gap:10px;color:var(--c-text-muted);padding:16px 0}

/* invite sheet */
.scrim{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center}
.sheet{width:100%;max-width:520px;max-height:92dvh;overflow:auto;background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-sheet) var(--r-sheet) 0 0;padding:20px 20px calc(24px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:14px;animation:rise .25s ease-out}
.sheet-head{display:flex;align-items:center;justify-content:space-between}
.sheet-qr{width:min(70vw,300px);align-self:center}
.qr{display:block;background:#fff;border-radius:var(--r-md)}
.join-url{text-align:center;font-weight:600;font-size:16px;overflow-wrap:anywhere}
@keyframes rise{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}
@media (min-width:700px){.scrim{align-items:center}.sheet{border-radius:var(--r-sheet)}}

/* big screen */
.screen{height:100dvh;overflow:hidden;display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(24px,3.5vw,72px);padding:clamp(24px,3.5vw,72px)}
.screen-join{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:clamp(16px,2.5vh,36px);min-width:0}
.screen-join-text{display:flex;flex-direction:column;gap:clamp(4px,1vh,12px)}
.lbl.big{font-size:clamp(12px,1.3vw,22px)}
.join-url.big{text-align:left;font-size:clamp(20px,2.6vw,52px);font-weight:700;margin-bottom:clamp(8px,2vh,28px)}
.big-code{display:flex;gap:clamp(6px,.8vw,16px)}
.big-letter{display:grid;place-items:center;width:1.05em;height:1.25em;font-size:clamp(44px,min(7vw,15vh),150px);font-weight:800;line-height:1;color:var(--c-accent);background:var(--c-panel);border:2px solid var(--c-line);border-radius:.14em}
.screen-qr{width:clamp(160px,min(26vw,38vh),460px);border-radius:clamp(8px,1vw,20px)}
.screen-roster{display:flex;flex-direction:column;gap:clamp(12px,2vh,28px);min-width:0;min-height:0;padding:clamp(18px,2.4vw,48px);background:var(--c-panel);border:1px solid var(--c-line);border-radius:clamp(16px,1.6vw,32px)}
.screen-roster-head{display:flex;align-items:baseline;justify-content:space-between;gap:16px}
.screen-heading{font-size:clamp(20px,2.4vw,48px);font-weight:800}
.count{font-size:clamp(16px,1.6vw,32px);font-weight:600;color:var(--c-text-muted)}
.tiles{list-style:none;margin:0;padding:clamp(8px,.8vw,14px) 0 0;display:grid;gap:clamp(10px,1.2vw,22px) clamp(8px,1vw,18px);grid-template-columns:repeat(var(--cols,2),minmax(0,1fr));grid-template-rows:repeat(var(--rows,1),minmax(0,1fr));flex:1;min-height:0}
.tile{position:relative;display:flex;align-items:center;gap:clamp(8px,.9vw,16px);min-width:0;height:100%;max-height:clamp(64px,7vw,140px);padding:0 clamp(8px,.9vw,16px);background:var(--c-raised);border:1px solid var(--c-line);border-radius:var(--r-md);animation:pop .4s cubic-bezier(.2,1.4,.4,1)}
.tile.offline{border-style:dashed;opacity:.75}
.tile .avatar{width:clamp(40px,3.6vw,88px)!important;height:clamp(40px,3.6vw,88px)!important;font-size:clamp(18px,1.7vw,40px)!important}
.tile-name{flex:1;min-width:0;font-size:clamp(14px,1.5vw,30px);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tile-badge{position:absolute;top:calc(-.5 * clamp(10px,.9vw,18px) - 4px);right:10px;display:inline-flex;align-items:center;gap:4px;padding:1px 8px 1px 6px;font-size:clamp(10px,.8vw,15px);font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--c-accent);background:var(--c-bg);border:1px solid var(--c-accent);border-radius:999px}
.tile-badge .icon{width:clamp(11px,.95vw,20px);height:clamp(11px,.95vw,20px)}
.tile-off{position:absolute;top:calc(-.5 * clamp(10px,.9vw,18px) - 4px);left:10px;padding:1px 8px;font-size:clamp(10px,.8vw,15px);font-weight:700;letter-spacing:.04em;text-transform:uppercase;background:var(--c-bg);border:1px solid var(--c-control);border-radius:999px;color:var(--c-text-muted)}
.tiles.cols-4 .avatar{width:clamp(34px,3vw,76px)!important;height:clamp(34px,3vw,76px)!important;font-size:clamp(15px,1.4vw,34px)!important}
.tiles.cols-5 .avatar,.tiles.cols-6 .avatar{width:clamp(28px,2.4vw,60px)!important;height:clamp(28px,2.4vw,60px)!important;font-size:clamp(13px,1.1vw,28px)!important}
.tiles.cols-5,.tiles.cols-6{gap:clamp(10px,1.2vw,22px) clamp(6px,.7vw,14px)}
.tiles.cols-5 .tile,.tiles.cols-6 .tile{gap:clamp(6px,.6vw,12px);padding:0 clamp(6px,.6vw,12px)}
.tiles.cols-5 .tile-name,.tiles.cols-6 .tile-name{font-size:clamp(12px,1.25vw,26px)}
.screen-empty{margin:auto;text-align:center;font-size:clamp(16px,1.8vw,32px);color:var(--c-text-muted)}
.screen-foot{display:flex;flex-direction:column;gap:12px;margin-top:auto}
.screen-status{display:flex;align-items:center;gap:12px;font-size:clamp(16px,1.8vw,36px);font-weight:600}
.screen-status .spinner{width:clamp(14px,1.2vw,26px);height:clamp(14px,1.2vw,26px)}
.screen-settings .chip-label{font-size:clamp(12px,1.1vw,22px)}
.screen.ingame{display:flex;align-items:center;justify-content:center}
.message.big,.page.big .message{max-width:min(1400px,100%)}
.message.big .message-title,.page.big .message-title{font-size:clamp(32px,4vw,80px)}
.message.big .phase-line{font-size:clamp(20px,2.4vw,48px)}
.page.big .muted,.message.big .muted{font-size:clamp(16px,1.8vw,32px)}
.tiles.centered-tiles{width:100%;flex:none;margin-top:clamp(12px,3vh,40px);text-align:left;grid-template-rows:none;grid-auto-rows:clamp(64px,7vw,140px)}
@media (max-aspect-ratio:1/1),(max-width:800px){
  .screen{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);height:auto;min-height:100dvh;overflow:auto}
  .screen-join{flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:center}
  .big-letter{font-size:clamp(40px,12vw,96px)}
  .screen-qr{width:min(40vw,260px)}
}
/* settings editor (host) */
.settings-block{display:flex;flex-direction:column;gap:10px;align-items:flex-start}
.tag.bot{color:var(--c-accent);border-color:var(--c-accent)}
.options{display:flex;flex-direction:column;gap:18px}
.options-lock{border:0;margin:0;padding:0;min-width:0;display:flex;flex-direction:column;gap:18px}
.options-lock:disabled{opacity:.75}
.modes{gap:14px}
.mode{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--c-line);border-radius:var(--r-md);background:var(--c-panel)}
.mode.locked .toggle-title,.mode.locked legend{color:var(--c-text-muted)}
.mode.locked .segmented,.segmented.locked{opacity:.45}
.mode .switch:disabled,.mode .seg-opt:disabled{cursor:default}
.mode-votes{display:flex;flex-wrap:wrap;gap:6px}
.mode-vote{display:inline-flex;align-items:center;gap:4px;min-height:36px;padding:4px 12px;border-radius:999px;border:1px solid var(--c-line);background:transparent;color:var(--c-text-muted);font-size:13px;font-weight:600}
.mode-vote[aria-pressed=true]{color:var(--c-accent);border-color:var(--c-accent);background:var(--c-accent-soft)}
.use-picks{align-self:flex-start}
.setup-head{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.setup-head .linkish{padding-left:0}
.screen-options{flex:1;min-height:0;overflow:auto;padding-right:8px}
.screen-host-actions .bot-controls{flex:1}
.settings-room{margin-top:6px;padding-top:14px;border-top:1px solid var(--c-line)}
.field{border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;min-width:0}
.field>.lbl,.field>legend{margin-bottom:2px;padding:0}
.stepper{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:48px}
.stepper-label{font-weight:600}
.stepper-ctl{display:flex;align-items:center;gap:6px}
.stepper-value{min-width:64px;text-align:center;font-weight:700;font-variant-numeric:tabular-nums;font-size:17px}
.ring-btn{border:1px solid var(--c-control-border);width:44px;height:44px}
.ring-btn:disabled{opacity:.3;cursor:default}
.segmented{display:flex;flex-wrap:wrap;gap:6px;padding:4px;border-radius:var(--r-md);background:var(--c-bg-deep);border:1px solid var(--c-line)}
.seg-opt{flex:1 1 auto;min-height:40px;padding:6px 12px;border:0;border-radius:9px;background:transparent;color:var(--c-text-muted);font-size:14px;font-weight:600}
.seg-opt[aria-checked=true]{background:var(--c-accent-soft);color:var(--c-accent);box-shadow:0 0 0 1.5px var(--c-accent) inset}
.toggle-row{display:flex;align-items:center;gap:14px;cursor:pointer}
.toggle-title{font-weight:600;display:block}
.block{display:block}
.switch{appearance:none;-webkit-appearance:none;width:52px;height:30px;border-radius:999px;background:var(--c-control);position:relative;flex-shrink:0;margin:0;cursor:pointer;transition:background .15s}
.switch::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:var(--c-text);transition:transform .15s}
.switch:checked{background:var(--c-accent)}
.switch:checked::after{transform:translateX(22px);background:var(--c-on-accent)}
.switch:focus-visible{outline:2px solid var(--c-accent);outline-offset:2px}

/* game screens (phone) */
.grow{flex:1;min-width:0}
.accent{color:var(--c-accent)}
.center-text{text-align:center}
.page.game{align-items:stretch;max-width:640px;margin:0 auto;width:100%;gap:16px}
.game-head{display:flex;align-items:center;gap:14px;min-height:52px}
.game-head-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.game-title{font-size:22px;font-weight:700;line-height:1.25;margin:0}
.ring{position:relative;display:grid;place-items:center;flex-shrink:0}
.ring-svg{position:absolute;inset:0;display:grid}
.ring-svg svg{width:100%;height:100%}
.ring-text{position:relative;font-weight:700;font-variant-numeric:tabular-nums;font-size:14px}
.ring.low .ring-text{color:var(--c-danger)}
.big-round .ring .ring-text{font-size:40px}
.big-head .ring .ring-text{font-size:24px}
.task-card{display:flex;flex-direction:column;gap:12px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-lg);padding:20px}
.textarea{height:auto;min-height:96px;padding:14px 16px;resize:none;line-height:1.35}
.char-count{text-align:right;margin-top:-6px}
.guess-layout{display:flex;flex-direction:column;gap:16px}
.guess-art{display:flex;flex-direction:column;gap:6px}
.drawing{display:block;width:100%;aspect-ratio:1;flex-shrink:0;background:#fff;border-radius:var(--r-lg)}
.story-list .step-drawing{width:min(100%,52dvh);margin:0 auto}
.guess-drawing{max-width:min(100%,62vh);margin:0 auto}
@media (min-width:900px){.page.game{max-width:1100px}.guess-layout{flex-direction:row;align-items:flex-start}.guess-art{flex:1.2}.guess-layout .task-card{flex:1;position:sticky;top:20px}}
.wait-body{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:20px 0}
.wait-badge{width:88px;height:88px;border-radius:50%;display:grid;place-items:center;background:var(--c-raised);color:var(--c-text-muted)}
.wait-badge.done{background:var(--c-accent-soft);color:var(--c-accent);animation:pop .4s cubic-bezier(.2,1.4,.4,1)}
.avatar-row{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;max-width:420px}
.progress{display:flex;align-items:center;gap:12px;width:100%;max-width:420px;align-self:center}
.progress-track{flex:1;height:8px;border-radius:4px;background:var(--c-line);overflow:hidden}
.progress-fill{height:100%;background:var(--c-accent);transition:width .3s ease}
.progress-text{font-size:14px;color:var(--c-text-muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.progress.big{max-width:min(900px,80vw)}
.progress.big .progress-track{height:clamp(8px,1vh,16px)}
.progress.big .progress-text{font-size:clamp(16px,1.6vw,32px)}
.draw-host{position:fixed;inset:0;z-index:20}

/* stories */
.story-page{padding-bottom:0}
.story-list{display:flex;flex-direction:column;gap:14px}
.story-item{scroll-margin-top:12px}
.step-card{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:var(--r-lg);background:var(--c-panel);border:1px solid var(--c-line);animation:pop .35s ease-out}
.step-card.current{border-color:var(--c-accent);box-shadow:0 0 0 1px var(--c-accent)}
.step-meta{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.step-author{font-weight:700;color:var(--c-accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.step-text{font-size:22px;font-weight:700;line-height:1.3;overflow-wrap:anywhere;margin:0}
.step-text.prompt{color:var(--c-accent)}
.react-row{display:flex;gap:8px}
.react-btn{flex:1;min-height:44px;border-radius:999px;border:1px solid var(--c-control);background:transparent;font-weight:700;font-size:18px}
.react-btn.match{flex:1.6;font-size:15px}
.react-btn[aria-pressed=true]{background:var(--c-accent-soft);border-color:var(--c-accent);color:var(--c-accent);box-shadow:0 0 0 1px var(--c-accent) inset}
.react-btn.up[aria-pressed=true]{background:rgba(0,158,115,.18);border-color:#009E73;box-shadow:0 0 0 1px #009E73 inset;color:var(--c-text)}
.react-btn.down[aria-pressed=true]{background:rgba(213,94,0,.2);border-color:#D55E00;box-shadow:0 0 0 1px #D55E00 inset;color:var(--c-text)}
.match-badge{color:#3BD69F}
.frames-tag{margin-left:8px;padding:1px 6px;border-radius:999px;border:1px solid var(--c-control);font-size:10px;letter-spacing:.04em;color:var(--c-text-muted)}
.react-btn:disabled{opacity:.5;cursor:default}
.reaction-counts{display:flex;gap:12px;font-weight:700;font-size:15px}
.points-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.points-list li{display:flex;align-items:center;gap:10px;font-weight:600}
.story-foot{position:sticky;bottom:0;margin-top:auto;padding:14px 0 calc(8px + env(safe-area-inset-bottom));background:linear-gradient(to top,var(--c-bg) 75%,transparent);display:flex;flex-direction:column;gap:8px;align-items:stretch;z-index:5}
.emoji-bar{display:flex;justify-content:space-between;gap:4px}
.emoji-btn{flex:1;height:40px;border:0;border-radius:var(--r-md);background:var(--c-raised);font-size:22px;line-height:1}
.emoji-btn:active{transform:scale(.9)}
.emoji-rain{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:25}
.floater{position:absolute;bottom:-60px;font-size:clamp(28px,4vw,64px);animation:floatup 2.6s ease-out forwards}
@keyframes floatup{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:1}100%{transform:translateY(-75vh) scale(1.1);opacity:0}}

/* favourite vote and results */
.fav-grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.fav-option{position:relative;width:100%;padding:0;border:0;background:none;text-align:left;border-radius:var(--r-lg)}
.fav-option .step-card{padding:10px}
.fav-option .step-text{font-size:16px}
.fav-option[aria-pressed=true] .step-card{border-color:var(--c-accent);box-shadow:0 0 0 2px var(--c-accent)}
.fav-picked{position:absolute;bottom:10px;left:50%;transform:translateX(-50%);white-space:nowrap;display:inline-flex;align-items:center;gap:4px;padding:2px 10px;border-radius:999px;background:var(--c-accent);color:var(--c-on-accent);font-size:12px;font-weight:700}
.results{display:flex;flex-direction:column;gap:22px}
.score-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.score-row{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);font-size:17px;animation:pop .4s ease-out}
.score-row.first{border-color:var(--c-accent);background:var(--c-accent-soft)}
.score-row.me .score-name{text-decoration:underline;text-underline-offset:4px}
.rank{width:28px;text-align:center;font-weight:800;color:var(--c-text-muted)}
.score-row.first .rank{color:var(--c-accent)}
.score-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.award-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.award{display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line)}
.top-fav .step-card{max-width:420px}

/* big screen as host */
.screen-host-actions{display:flex;gap:clamp(8px,1vw,16px);margin-top:clamp(6px,1vh,14px)}
.screen-host-actions .btn{height:clamp(48px,4.4vw,76px);font-size:clamp(16px,1.4vw,26px);padding:0 clamp(16px,1.6vw,30px)}
.screen-start{flex:1}
.tile-kick{position:absolute;top:6px;right:6px;min-width:28px;height:28px;padding:0 8px;border-radius:999px;border:1px solid var(--c-control);background:var(--c-bg);color:var(--c-text-muted);font-size:14px;font-weight:700;opacity:0;transition:opacity .15s}
.tile:hover .tile-kick,.tile-kick:focus-visible,.tile-kick.armed{opacity:1}
.tile-kick.armed{background:var(--c-danger);border-color:var(--c-danger);color:var(--c-on-accent)}
@media (hover:none){.tile-kick{opacity:.8}}
.tile-make-host{position:absolute;top:6px;left:6px;min-width:28px;height:28px;padding:0 8px;border-radius:999px;border:1px solid var(--c-control);background:var(--c-bg);color:var(--c-accent);font-size:13px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;opacity:0;transition:opacity .15s}
.tile:hover .tile-make-host,.tile-make-host:focus-visible,.tile-make-host.armed{opacity:1}
.tile-make-host.armed{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-on-accent)}
@media (hover:none){.tile-make-host{opacity:.8}}
.phone-end-game{position:fixed;left:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:30;display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 12px;border-radius:999px;border:1px solid var(--c-control-border);background:rgba(28,29,33,.88);color:var(--c-text-muted);font-size:13px;font-weight:700;backdrop-filter:blur(6px)}
.phone-end-game .icon{color:var(--c-accent)}
.phone-end-game.armed{background:var(--c-danger);border-color:var(--c-danger);color:var(--c-on-accent)}
.event-flash{position:fixed;left:50%;top:22vh;z-index:40;display:flex;align-items:center;gap:clamp(12px,1.4vw,24px);max-width:min(1400px,86vw);padding:clamp(16px,2vw,34px) clamp(22px,3vw,52px);border-radius:28px;background:var(--c-raised);border:3px solid var(--c-accent);box-shadow:0 0 0 8px rgba(0,0,0,.35),0 30px 80px rgba(0,0,0,.6);font-size:clamp(24px,2.6vw,52px);font-weight:800;line-height:1.2;transform:translateX(-50%);animation:flash-in .5s cubic-bezier(.2,1.6,.4,1) both,flash-out .5s ease-in 2.9s forwards;pointer-events:none}
.event-flash.good{border-color:#3ddc84;background:linear-gradient(135deg,#123d27,#1c1d21 70%)}
.event-flash.bad{border-color:var(--c-danger);background:linear-gradient(135deg,#4a1512,#1c1d21 70%);animation:flash-in .5s cubic-bezier(.2,1.6,.4,1) both,flash-shake .45s ease .5s,flash-out .5s ease-in 2.9s forwards}
.event-flash-icon{display:grid;place-items:center;flex:none;width:clamp(48px,4.4vw,88px);height:clamp(48px,4.4vw,88px);border-radius:50%;background:var(--c-accent);color:var(--c-on-accent);font-size:1.1em}
.event-flash.good .event-flash-icon{background:#3ddc84;color:#0b2416}
.event-flash.bad .event-flash-icon{background:var(--c-danger);color:#fff}
@keyframes flash-in{from{opacity:0;transform:translateX(-50%) scale(.6) translateY(-30px)}to{opacity:1;transform:translateX(-50%)}}
@keyframes flash-out{to{opacity:0;transform:translateX(-50%) translateY(-24px) scale(.96)}}
@keyframes flash-shake{20%,60%{transform:translateX(calc(-50% - 14px))}40%,80%{transform:translateX(calc(-50% + 14px))}}
.arrival-pops{position:fixed;left:50%;bottom:clamp(20px,4vh,60px);z-index:30;display:flex;flex-wrap:wrap;justify-content:center;gap:12px;width:min(1400px,90vw);transform:translateX(-50%);pointer-events:none}
.arrival-pop{display:inline-flex;align-items:center;gap:10px;padding:8px 18px 8px 8px;border-radius:999px;background:var(--c-raised);border:2px solid var(--c-accent);font-size:clamp(18px,1.5vw,28px);box-shadow:0 10px 30px rgba(0,0,0,.5);animation:pop-up 2.6s cubic-bezier(.2,1.5,.4,1) both}
@keyframes pop-up{0%{opacity:0;transform:translateY(40px) scale(.6)}12%{opacity:1;transform:translateY(-8px) scale(1.08)}20%{transform:none}82%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-20px)}}
.bl-reveal.big .bl-revealed{animation:reveal-in .6s cubic-bezier(.2,1.4,.4,1) both;animation-delay:calc(var(--i,0) * 900ms)}
.bl-reveal.big .bl-revealed.real{animation:reveal-in .6s cubic-bezier(.2,1.4,.4,1) both,real-glow 1.6s ease-in-out infinite;animation-delay:calc(var(--i,0) * 900ms),calc(var(--i,0) * 900ms + 600ms)}
@keyframes reveal-in{from{opacity:0;transform:translateX(-40px) scale(.9)}to{opacity:1;transform:none}}
@keyframes real-glow{50%{box-shadow:0 0 0 4px var(--c-accent),0 0 40px var(--c-accent)}}
.bl-option.just-matched{animation:matched-pop .9s cubic-bezier(.2,1.6,.4,1)}
@keyframes matched-pop{0%{transform:scale(.9);box-shadow:0 0 0 0 #3ddc84}40%{transform:scale(1.05);box-shadow:0 0 0 6px #3ddc84}100%{transform:none;box-shadow:0 0 0 0 transparent}}
@media (prefers-reduced-motion:reduce){.event-flash,.arrival-pop,.bl-reveal.big .bl-revealed,.bl-option.just-matched{animation-duration:.01ms!important;animation-delay:0s!important}}
/* whose turn it is: the big screen's spotlight, and the flash on the phone of whoever is up */
.turn-frame{position:fixed;inset:0;z-index:28;pointer-events:none;box-shadow:inset 0 0 0 clamp(4px,.4vw,9px) var(--turn),inset 0 0 clamp(40px,5vw,120px) -10px var(--turn);animation:turn-frame 1.1s ease-out both,turn-breathe 3s ease-in-out 1.1s infinite}
.turn-pill{position:fixed;left:50%;bottom:clamp(14px,2.2vh,36px);z-index:29;display:flex;align-items:center;gap:clamp(10px,1vw,20px);max-width:56vw;padding:clamp(8px,.7vw,14px) clamp(18px,1.8vw,36px) clamp(8px,.7vw,14px) clamp(8px,.7vw,14px);border-radius:999px;background:var(--c-raised);border:3px solid var(--turn);box-shadow:0 14px 44px rgba(0,0,0,.6);pointer-events:none;transform:translateX(-50%);transform-origin:50% 100%;animation:turn-in 2.4s cubic-bezier(.2,1.2,.4,1) both,turn-nudge 9s ease-in-out 20s infinite}
.turn-faces{display:flex;flex:none}
.turn-faces .avatar{width:clamp(40px,3.4vw,72px)!important;height:clamp(40px,3.4vw,72px)!important}
.turn-faces .avatar+.avatar{margin-left:-14px}
.turn-words{display:flex;flex-direction:column;min-width:0;line-height:1.2;font-size:clamp(14px,1.1vw,24px);color:var(--c-text-muted)}
.turn-words b{font-size:clamp(20px,1.9vw,42px);font-weight:800;color:var(--c-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@keyframes turn-frame{0%{opacity:0}30%{opacity:1}}
@keyframes turn-breathe{50%{opacity:.45}}
@keyframes turn-in{0%{opacity:0;transform:translateX(-50%) translateY(60px) scale(1)}18%,65%{opacity:1;transform:translateX(-50%) translateY(-10vh) scale(1.7)}100%{transform:translateX(-50%)}}
@keyframes turn-nudge{0%,12%,100%{transform:translateX(-50%)}2%,6%{transform:translateX(calc(-50% - 10px)) rotate(-1.5deg)}4%,8%{transform:translateX(calc(-50% + 10px)) rotate(1.5deg)}}
.your-turn{position:fixed;inset:0;z-index:45;pointer-events:none;display:flex;justify-content:center;align-items:center;box-shadow:inset 0 0 0 6px var(--c-accent),inset 0 0 60px var(--c-accent);animation:your-turn 1.8s ease-out both}
.your-turn-text{padding:10px 24px;border-radius:999px;background:var(--c-accent);color:var(--c-on-accent);font-size:22px;font-weight:800}
@keyframes your-turn{0%{opacity:0}10%,28%{opacity:1}19%{opacity:.35}70%{opacity:1}100%{opacity:0;visibility:hidden}}
/* Hex Harvest's board fills the middle: the name goes under the side panel instead. */
.hv-big~.turn-spot .turn-pill{left:79%;max-width:38vw}
@media (prefers-reduced-motion:reduce){.turn-frame,.turn-pill{animation:none}}
/* the big screen's host menu, beside the music */
.host-menu{position:relative}
.host-menu-btn{display:inline-flex;align-items:center;gap:6px}
.host-menu-btn .sound-theme-name{max-width:9ch}
.host-menu-btn .icon{color:var(--c-accent)}
.host-menu-who{display:inline-flex;align-items:center;gap:10px;min-width:0}
.host-menu-who span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.suggest-open{width:100%;margin-top:4px}
.suggest-kinds{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0}
.suggest-kinds .chip{height:38px;padding:0 14px;border-radius:999px;border:1px solid var(--c-control);background:transparent;color:var(--c-text-muted);font-weight:700}
.suggest-kinds .chip.on{background:var(--c-accent-soft);border-color:var(--c-accent);color:var(--c-accent)}
.suggest-text{min-height:110px;resize:vertical;font:inherit;line-height:1.4;padding-top:10px}
.suggest-thanks{color:#3ddc84;font-weight:700}
.suggest-page-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.suggest-list{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:10px}
.suggest-item{padding:14px 16px;border-radius:var(--r-md);background:var(--c-raised);border:1px solid var(--c-control);border-left:4px solid var(--c-accent)}
.suggest-item.bug{border-left-color:var(--c-danger)}
.suggest-item.feature{border-left-color:#5aa9ff}
.suggest-meta{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.suggest-body{margin:8px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
.end-game{display:inline-flex;align-items:center;gap:6px}
.end-game.armed{background:var(--c-danger);border-color:var(--c-danger);color:var(--c-on-accent)}
.tile-bot{position:absolute;bottom:6px;right:8px;font-size:clamp(9px,.7vw,13px);font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--c-accent)}
.host-bar{position:fixed;right:clamp(12px,1.6vw,32px);bottom:clamp(12px,1.6vw,32px);z-index:30;display:flex;align-items:center;gap:clamp(10px,1vw,18px)}
.big-next{height:clamp(56px,5vw,88px);min-width:clamp(160px,14vw,280px);font-size:clamp(18px,1.6vw,30px)}

/* big screen: join corner during the game (bottom left) */
.join-corner{position:fixed;left:clamp(10px,1.2vw,24px);bottom:clamp(10px,1.2vw,24px);z-index:30;display:flex;align-items:center;gap:clamp(8px,.8vw,14px);padding:clamp(6px,.6vw,10px);padding-right:clamp(10px,1vw,18px);border-radius:var(--r-md);background:rgba(22,23,26,.92);border:1px solid var(--c-line);backdrop-filter:blur(6px)}
.join-corner-qr{width:clamp(64px,6.5vw,128px);border-radius:8px}
.join-corner-text{display:flex;flex-direction:column;gap:2px}
.join-corner .lbl{font-size:clamp(10px,.75vw,14px)}
.join-corner-code{font-size:clamp(20px,2.2vw,44px);font-weight:800;letter-spacing:.12em;color:var(--c-accent);line-height:1}

/* big screen: music control (top right) */
.sound-ctl{position:fixed;top:clamp(12px,1.6vw,28px);right:clamp(12px,1.6vw,28px);z-index:35;display:flex;align-items:center;gap:8px}
.sound-btn{width:clamp(44px,3.4vw,64px);height:clamp(44px,3.4vw,64px);border-radius:50%;border:1px solid var(--c-control-border);background:rgba(28,29,33,.85);display:grid;place-items:center;color:var(--c-accent);backdrop-filter:blur(6px)}
.sound-btn.off,.sound-btn.fs{color:var(--c-text-muted)}
.fs-btn{flex-shrink:0;border:1px solid var(--c-control);width:44px;height:44px;color:var(--c-text-muted)}
.sound-btn .icon{width:55%;height:55%}
.sound-theme{height:clamp(36px,2.6vw,48px);padding:0 14px;border-radius:999px;border:1px solid var(--c-control);background:rgba(28,29,33,.85);font-size:clamp(13px,1vw,18px);font-weight:600;color:var(--c-text-muted)}
.sound-hint{font-size:clamp(12px,.9vw,16px);color:var(--c-text-muted);background:rgba(28,29,33,.85);padding:6px 12px;border-radius:999px;animation:pulse 2s ease-in-out infinite}
.sound-menu{position:absolute;top:calc(100% + 8px);right:0;display:flex;flex-direction:column;min-width:240px;max-width:min(360px,90vw);max-height:min(70vh,640px);overflow-y:auto;padding:6px;border-radius:var(--r-md);background:var(--c-raised);border:1px solid var(--c-control);box-shadow:0 10px 30px rgba(0,0,0,.5)}
.sound-menu button{height:44px;padding:0 14px;border:0;border-radius:9px;background:transparent;text-align:left;font-size:16px;font-weight:600;color:var(--c-text-muted)}
.sound-menu button[aria-checked=true]{background:var(--c-accent-soft);color:var(--c-accent)}
.sound-menu [role=radiogroup]{display:flex;flex-direction:column}
.sound-menu-genre{display:flex;flex-direction:column}
.sound-menu-head{margin:10px 14px 4px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--c-text-muted);opacity:.75}
.sound-menu [role=radio]{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%}
.sound-menu-count{font-size:13px;font-weight:600;opacity:.6}
.sound-menu-player{margin-top:6px;padding:8px 6px 4px;border-top:1px solid var(--c-control);display:flex;flex-direction:column;gap:6px}
.sound-now{margin:0 8px;font-size:14px;color:var(--c-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sound-menu-row{display:flex;gap:6px}
.sound-menu-row button{flex:1;text-align:center;justify-content:center;white-space:nowrap;padding:0 10px;font-size:14px;border:1px solid var(--c-control)}
.sound-shuffle[aria-checked=true]{background:var(--c-accent-soft);color:var(--c-accent)}
.sound-menu-tip{margin:8px 10px 4px;font-size:13px;line-height:1.4;color:var(--c-text-muted);max-width:260px}
.sound-theme-name{display:inline-block;max-width:16ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom}
@keyframes pulse{50%{opacity:.55}}
/* Keep clear of the corner controls: music and full screen (top right), the join QR (bottom left, in game). */
.big-head{padding-right:clamp(340px,29vw,540px)}
.big-game{padding-bottom:clamp(100px,9.5vw,190px)}
.screen{padding-top:clamp(64px,5.6vw,108px)}

/* big screen in game */
.big-game{position:relative;min-height:100dvh;display:flex;flex-direction:column;gap:clamp(12px,2.4vh,36px);padding:clamp(20px,3vw,64px);overflow:hidden}
.big-game.center{align-items:center;justify-content:center}
.big-head{display:flex;align-items:center;justify-content:space-between;gap:24px}
.big-label{font-size:clamp(16px,1.6vw,34px);font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--c-text-muted)}
.big-status{display:flex;align-items:center;gap:12px;font-size:clamp(16px,1.6vw,32px);font-weight:600}
.big-title{font-size:clamp(36px,5vw,110px);font-weight:800;letter-spacing:-.02em;margin:0}
.big-round{display:flex;flex-direction:column;align-items:center;gap:clamp(16px,3vh,44px);width:100%}
.big-reveal{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) clamp(140px,14vw,260px);gap:clamp(16px,2vw,40px);align-items:start}
.big-reveal>.step-card.big{justify-self:center}
.step-card.big{width:fit-content;max-width:100%;padding:clamp(12px,1.2vw,24px)}
.step-card.big .step-drawing{width:min(62vw,calc(100dvh - clamp(170px,22vh,300px)))}
.step-card.big.prompt,.step-card.big.guess{width:min(100%,1200px);min-height:min(50dvh,600px);justify-content:center}
.step-card.big .step-text{font-size:clamp(32px,5vw,96px);text-align:center;padding:clamp(16px,4vh,60px) 0}
.step-card.big .lbl{font-size:clamp(12px,1.1vw,22px)}
.big-strip{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:clamp(8px,.8vw,16px);max-height:calc(100dvh - clamp(120px,14vh,220px));overflow:hidden;justify-content:flex-start}
.big-strip li{flex-shrink:0}
.big-strip .step-card{padding:8px;gap:6px;animation:none}
.big-strip .step-text{font-size:clamp(12px,1vw,20px)}
.big-strip .lbl{font-size:10px}
.big-strip .step-drawing{width:min(100%,clamp(80px,9vw,170px));margin:0 auto}
.big-unmask{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,3fr) minmax(260px,1fr);gap:clamp(16px,2vw,40px)}
.big-chain{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(clamp(160px,15vw,300px),1fr));gap:clamp(10px,1vw,20px);align-content:start;overflow:auto}
.big-chain .step-text{font-size:clamp(16px,1.6vw,30px)}
.big-chain .step-author,.big-chain .reaction-counts{font-size:clamp(14px,1.2vw,24px)}
.big-points{display:flex;flex-direction:column;gap:16px;padding:clamp(16px,1.6vw,32px);background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-lg)}
.big-points .points-list li{font-size:clamp(16px,1.5vw,30px)}
.big-gallery{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(clamp(140px,13vw,260px),1fr));gap:clamp(10px,1vw,20px)}
.results.big{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:clamp(16px,2.5vw,48px);align-items:start}
.results.big .score-row{font-size:clamp(18px,1.8vw,36px);padding:clamp(10px,1vh,18px) clamp(14px,1.2vw,24px)}
.results.big .rank{width:auto;min-width:1.4em}
.results.big .award strong{font-size:clamp(16px,1.5vw,30px)}
.results.big .lbl{font-size:clamp(12px,1vw,20px)}
.results.big section:first-child{grid-row:span 3}
.results .step-card.big{min-height:0;width:100%}
.results .step-card.big .step-text{font-size:clamp(22px,2.4vw,48px);padding:clamp(8px,2vh,24px) 0}
.results .step-card.big .step-drawing{width:min(100%,calc(100dvh - 520px),520px);min-width:160px;margin:0 auto}
.scoring-note{margin-top:8px}
.results.big .top-fav .step-drawing{width:clamp(140px,calc(100dvh - 640px),440px)}
.results.big .top-fav .step-card{padding:clamp(8px,.8vw,16px)}
@media (max-aspect-ratio:1/1),(max-width:800px){.big-unmask,.results.big{grid-template-columns:1fr}}

/* rule book */
.rules-sheet{gap:12px;max-width:640px}
.rules-search{flex:none;height:44px;font-size:16px}
.rules-check{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:var(--r-md);background:var(--c-bg-deep);border:1px solid var(--c-line)}
.rules-check .input{font-size:16px;text-transform:uppercase}
.rules-verdict{font-weight:700}
.rules-verdict.valid{color:#3BD69F}
.rules-verdict.unknown,.rules-verdict.failed{color:var(--c-danger)}
.rules-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.rule{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:var(--r-md);background:var(--c-raised);border:1px solid var(--c-line)}
.rule-title{margin:0;font-size:16px;font-weight:700;display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.rule-text{line-height:1.5}
.rule-option{color:var(--c-accent);font-weight:600}
.rule-house{line-height:1.5;color:var(--c-text-muted);padding:8px 10px;border-left:3px solid var(--c-accent);background:var(--c-accent-soft);border-radius:0 8px 8px 0}
.big-rules{height:clamp(44px,3.6vw,64px);font-size:clamp(14px,1.2vw,22px);margin-left:auto}

/* home: one column on a phone, the whole width on a computer */
.home-start{display:grid;gap:16px}
@media (min-width:860px){.shell.home{max-width:1080px;gap:20px}.home-start{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.home .game-menu{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.home-start .card>.stack{margin-top:auto;flex-direction:row}.home-start .stack .btn{flex:1}}
.tagline{text-wrap:pretty}
.game-item .lbl{margin-top:auto;padding-top:4px}

/* home: the games */
.game-menu{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.game-item{display:flex;flex-direction:column;gap:4px;padding:12px 14px;border-radius:var(--r-md);background:var(--c-raised);border:1px solid var(--c-line)}
.game-item-name{font-weight:700;font-size:17px}

/* lobby: the host picks a game */
.pick-list{list-style:none;margin:0 0 8px;padding:0;display:flex;flex-direction:column;gap:8px}
.pick-card{display:flex;align-items:center;gap:12px;width:100%;height:100%;padding:12px 14px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-md);text-align:left}
button.pick-card:hover{border-color:var(--c-control-border)}
.pick-card.on,button.pick-card.on:hover{border-color:var(--c-accent);background:var(--c-accent-soft)}
.pick-card.unfit:not(.on) .pick-name{color:var(--c-text-muted)}
.pick-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.pick-name{font-size:17px;font-weight:700}
.pick-mark{display:grid;place-items:center;flex:none;color:var(--c-accent)}
.pick.big .section-lbl{font-size:clamp(11px,.9vw,18px);margin-bottom:6px}
/* Five to a row, every card the same height; a long name wraps onto a second line rather than being cut short. */
.pick.big .pick-list{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-auto-rows:1fr;gap:clamp(6px,.5vw,12px);margin:0}
.pick.big .pick-card{gap:4px;padding:clamp(4px,.4vw,10px) clamp(7px,.6vw,14px);background:var(--c-raised)}
.pick.big .pick-card.on{background:var(--c-accent-soft)}
.pick.big .pick-name{font-size:clamp(12px,.92vw,24px);line-height:1.15;text-wrap:balance}

/* word tiles: the player's board */
.wt{position:fixed;inset:0;display:flex;flex-direction:column;gap:8px;padding:max(10px,env(safe-area-inset-top)) 12px max(10px,env(safe-area-inset-bottom));max-width:900px;margin:0 auto;user-select:none;-webkit-user-select:none}
.wt-head{min-height:44px}
.wt-bunch{font-size:18px;font-weight:700}
.wt-rivals{list-style:none;margin:0;padding:0;display:flex;gap:6px;overflow-x:auto;flex-shrink:0;scrollbar-width:none}
.wt-rival{display:flex;align-items:center;gap:6px;padding:3px 10px 3px 4px;border-radius:999px;background:var(--c-panel);border:1px solid var(--c-line);font-size:13px;white-space:nowrap}
.wt-rival.me{border-color:var(--c-control-border)}
.wt-rival-name{max-width:90px;overflow:hidden;text-overflow:ellipsis;font-weight:600}
.wt-rival-count{color:var(--c-text-muted);font-variant-numeric:tabular-nums}
.wt-note{min-height:20px;font-size:13px;line-height:1.5;color:var(--c-text-muted);flex-shrink:0}
.wt-note.refused{color:var(--c-danger);font-weight:600}
.wt-stage{position:relative;flex:1;min-height:0;display:flex}
.wt-zoom{position:absolute;right:8px;bottom:8px;z-index:5;display:flex;gap:6px}
.wt-zoom .ring-btn{width:36px;height:36px;background:rgba(22,23,26,.85)}
.wt-scroller{flex:1;min-width:0;min-height:0;overflow:auto;border-radius:var(--r-md);border:1px solid var(--c-line);background:var(--c-bg-deep);overscroll-behavior:contain}
.wt-board{position:relative;background:var(--wt-board)}
.wt-board::before{content:"";position:absolute;inset:0;pointer-events:none;background-image:linear-gradient(to right,var(--wt-line) 1px,transparent 1px),linear-gradient(to bottom,var(--wt-line) 1px,transparent 1px);background-size:var(--cell) var(--cell)}
.wt-tile{width:var(--cell);height:var(--cell);padding:0;display:grid;place-items:center;border-radius:calc(var(--cell) * .16);border:1px solid var(--wt-edge);background:var(--wt-tile);color:var(--wt-ink);box-shadow:var(--wt-shadow);font-weight:800;font-size:calc(var(--cell) * .58);line-height:1;touch-action:none;cursor:grab}
.wt-board .wt-tile{position:absolute;width:calc(var(--cell) - 1px);height:calc(var(--cell) - 1px);margin:1px 0 0 1px}
.wt-tile.dragging{opacity:.35}
.wt-tile.typed{box-shadow:0 0 0 2px var(--c-accent),0 0 12px 2px rgba(255,122,69,.75);z-index:1}
/* Scrabble mode: a letter's value in the corner of its tile, and the premium squares under the tiles. */
.wt-tile{position:relative}
.wt-board .wt-tile,.wt-ghost{position:absolute}
.wt-ghost{position:fixed}
.wt-val{position:absolute;right:calc(var(--cell) * .07);bottom:calc(var(--cell) * .05);font-size:calc(var(--cell) * .26);font-weight:700;line-height:1;opacity:.8}
.wt-prem{position:absolute;width:calc(var(--cell) - 1px);height:calc(var(--cell) - 1px);margin:1px 0 0 1px;display:grid;place-items:center;border-radius:3px;font-size:calc(var(--cell) * .3);font-weight:800;letter-spacing:.02em;line-height:1;color:rgba(255,255,255,.92);pointer-events:none}
.wt-prem-dl{background:rgba(86,180,233,.55)}
.wt-prem-tl{background:rgba(0,114,178,.8)}
.wt-prem-dw{background:rgba(204,121,167,.65)}
.wt-prem-tw{background:rgba(213,94,0,.8)}
.wt-score{color:var(--c-accent)}
.wt-tile.in-word{box-shadow:0 0 0 2px var(--c-accent);z-index:1}
/* A word the room doesn't know: a yellow border on its tiles and a question mark on its last (or top) one. */
.wt-tile.unknown{outline:3px solid #F2C200;outline-offset:-3px}
.wt-q{position:absolute;top:-6px;right:-6px;z-index:4;width:15px;height:15px;border-radius:50%;display:grid;place-items:center;background:#F2C200;color:#111214;border:1px solid #111214;font-size:10px;font-weight:800;line-height:1}
.wt-tile.selected{outline:3px solid var(--c-accent);outline-offset:1px;z-index:2}
.wt-tile.fresh{animation:wtfresh 1s ease-in-out 3}
@keyframes wtfresh{50%{box-shadow:0 0 0 4px var(--c-accent)}}
/* A letter typed without a tile for it: a flat red block, nothing like a real tile. */
.wt-tile.wt-phantom{background:#C62828;border-color:#7F1D1D;color:#fff;box-shadow:none;border-radius:2px;cursor:default;pointer-events:none}
.wt-cursor{position:absolute;z-index:3;width:calc(var(--cell) - 1px);height:calc(var(--cell) - 1px);margin:1px 0 0 1px;display:grid;place-items:center;border-radius:calc(var(--cell) * .16);box-shadow:0 0 0 2px var(--c-accent),0 0 0 4px rgba(0,0,0,.45);color:var(--c-accent);font-weight:800;font-size:calc(var(--cell) * .5);line-height:1;pointer-events:none;text-shadow:0 0 3px #000,0 0 3px #000}
.wt-trail{position:absolute;pointer-events:none;border-radius:calc(var(--cell) * .16)}
.wt-keys{position:fixed;left:0;bottom:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;pointer-events:none}
.wt-keys-btn{font-weight:800;font-size:14px}
.wt-select-btn[aria-pressed=true],.wt-move[aria-pressed=true]{border-color:var(--c-accent);color:var(--c-accent);background:var(--c-accent-soft)}
.wt-select-ico{width:16px;height:16px;border:2px dashed currentColor;border-radius:3px}
.wt-board.selecting{touch-action:none;cursor:crosshair}
.wt-marquee{position:absolute;z-index:3;pointer-events:none;border:2px dashed var(--c-accent);background:rgba(255,122,69,.14);border-radius:4px}
.wt-phantom.in-word{box-shadow:0 0 0 2px var(--c-accent)}
.wt-keys-btn[aria-pressed=true]{border-color:var(--c-accent);color:var(--c-accent);background:var(--c-accent-soft)}
.wt-ghost{position:fixed;z-index:60;pointer-events:none;transform:translate(-50%,-75%) scale(1.25);box-shadow:0 8px 20px rgba(0,0,0,.5)}
.wt-theme{position:relative;flex-shrink:0}
.wt-theme-menu{position:absolute;top:calc(100% + 8px);right:0;z-index:20;display:flex;flex-direction:column;min-width:170px;padding:6px;border-radius:var(--r-md);background:var(--c-raised);border:1px solid var(--c-control);box-shadow:0 10px 30px rgba(0,0,0,.5)}
.wt-theme-menu button{display:flex;align-items:center;gap:10px;height:44px;padding:0 12px;border:0;border-radius:9px;background:transparent;text-align:left;font-size:15px;font-weight:600;color:var(--c-text-muted)}
.wt-theme-menu button[aria-checked=true]{background:var(--c-accent-soft);color:var(--c-accent)}
.wt-swatch{display:grid;place-items:center;width:28px;height:28px;border-radius:6px;background:var(--wt-board);border:1px solid var(--c-control)}
.wt-swatch-tile{display:grid;place-items:center;width:18px;height:18px;border-radius:3px;background:var(--wt-tile);border:1px solid var(--wt-edge);color:var(--wt-ink);font-size:11px;font-weight:800;line-height:1}

/* word tiles: board looks. Each sets the board, its grid lines, and the tiles. */
[data-wt-theme=classic]{--wt-board:var(--c-bg-deep);--wt-line:var(--c-line);--wt-tile:#F3E3B5;--wt-edge:#B89B5E;--wt-ink:#111214;--wt-shadow:none}
[data-wt-theme=wood]{
  --wt-board:repeating-linear-gradient(91deg,rgba(0,0,0,.11) 0 2px,transparent 2px 9px,rgba(255,255,255,.04) 9px 11px,transparent 11px 23px),repeating-linear-gradient(89deg,rgba(50,24,8,.2) 0 1px,transparent 1px 37px),linear-gradient(90deg,#6B4226,#7A4D2C 30%,#5F3A21 62%,#74482A);
  --wt-line:rgba(0,0,0,.26);
  --wt-tile:linear-gradient(98deg,rgba(150,100,45,.2) 0 7%,transparent 7% 31%,rgba(150,100,45,.14) 31% 37%,transparent 37% 68%,rgba(150,100,45,.17) 68% 75%,transparent 75%),linear-gradient(180deg,#F0D9A8,#DDBE84);
  --wt-edge:#A07C45;--wt-ink:#2B1A0C;--wt-shadow:0 2px 0 #7E5F33,inset 0 1px 0 rgba(255,255,255,.5)}
[data-wt-theme=quartz]{
  --wt-board:radial-gradient(circle at 20% 30%,rgba(255,255,255,.55) 0 8%,transparent 32%) 0 0/220px 180px,radial-gradient(circle at 70% 60%,rgba(255,196,214,.4) 0 10%,transparent 36%) 0 0/260px 240px,linear-gradient(135deg,#E9DFE6,#D9CFE0 50%,#E6DCD8);
  --wt-line:rgba(90,70,100,.2);
  --wt-tile:linear-gradient(135deg,#FFFFFF,#F1E9F4 55%,#E0D3E9);
  --wt-edge:#B4A2C2;--wt-ink:#33283D;--wt-shadow:0 2px 0 #A28FB2,inset 0 1px 0 #fff}
[data-wt-theme=marble]{
  --wt-board:linear-gradient(115deg,transparent 0 42%,rgba(255,255,255,.11) 42% 43%,transparent 43%) 0 0/340px 300px,linear-gradient(65deg,transparent 0 60%,rgba(255,255,255,.07) 60% 60.6%,transparent 60.6%) 0 0/260px 380px,linear-gradient(160deg,#2C3338,#1F2529 50%,#2A3035);
  --wt-line:rgba(255,255,255,.09);
  --wt-tile:linear-gradient(120deg,transparent 0 38%,rgba(120,125,135,.36) 38% 41%,transparent 41% 72%,rgba(120,125,135,.22) 72% 74%,transparent 74%),linear-gradient(180deg,#F6F5F2,#E3E1DC);
  --wt-edge:#A9A7A2;--wt-ink:#1D2023;--wt-shadow:0 2px 0 #8A8883,inset 0 1px 0 #fff}
/* Lava kept low: dark basalt, dim ember seams, warm letters. No bright reds, nothing moving. */
[data-wt-theme=lava]{
  --wt-board:radial-gradient(ellipse at 30% 40%,rgba(255,120,50,.09),transparent 60%) 0 0/420px 360px,linear-gradient(72deg,transparent 0 48%,rgba(255,110,40,.15) 48% 48.8%,transparent 48.8%) 0 0/300px 260px,linear-gradient(-58deg,transparent 0 55%,rgba(255,90,30,.11) 55% 55.6%,transparent 55.6%) 0 0/360px 420px,#171210;
  --wt-line:rgba(255,140,80,.09);
  --wt-tile:linear-gradient(180deg,#3A2A24,#2A1E1A);
  --wt-edge:#6B3F2C;--wt-ink:#FFBF8F;--wt-shadow:0 2px 0 #120B08,inset 0 0 0 1px rgba(255,130,60,.12)}
.wt-rack{--cell:44px;flex-shrink:0;display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start;min-height:58px;max-height:28dvh;overflow:auto;padding:6px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line)}
.wt-rack.empty{border-style:dashed}
.wt-actions{display:flex;gap:8px;align-items:center;flex-shrink:0}
.wt-actions .btn{padding:0 10px;min-width:0}
.wt-bank,.wt-dump{flex:1}
.wt-peel{flex:1.6}

/* word tiles: standings and results */
.wt-standings{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px;width:100%}
.wt-standing{display:grid;grid-template-columns:auto minmax(0,1.2fr) minmax(40px,2fr) auto auto;align-items:center;gap:10px}
.wt-standing-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wt-standing-count,.wt-standing-peels{font-size:13px;color:var(--c-text-muted);white-space:nowrap;font-variant-numeric:tabular-nums}
.wt-standing .progress-track{display:block}
.wt-standing .progress-fill{display:block}
.wt-standings.big{gap:clamp(10px,1.6vh,24px);max-width:1400px}
.wt-standings.big .wt-standing{gap:clamp(10px,1.2vw,24px)}
.wt-standings.big .wt-standing-name{font-size:clamp(18px,1.8vw,36px)}
.wt-standings.big .wt-standing-count,.wt-standings.big .wt-standing-peels{font-size:clamp(14px,1.3vw,26px)}
.wt-standings.big .progress-track{height:clamp(8px,1vh,16px)}
.wt-boards{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}
.wt-boards.big{--mini:44px;display:grid;grid-template-columns:repeat(auto-fit,minmax(clamp(260px,26vw,560px),1fr));align-items:start;overflow:auto}
.wt-result{container-type:inline-size;display:flex;flex-direction:column;gap:10px;padding:12px 14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line)}
.wt-result.first{border-color:var(--c-accent);background:var(--c-accent-soft)}
.wt-result.me .score-name{text-decoration:underline;text-underline-offset:4px}
.wt-result-head{display:flex;align-items:center;gap:10px;font-size:17px}
.wt-result-left{font-size:13px;color:var(--c-text-muted);white-space:nowrap}
.wt-result-bad{color:var(--c-danger)}
.wt-boards.live{flex:1;min-height:0;align-content:start}
.wt-boards.big .wt-result-head{font-size:clamp(17px,1.6vw,30px)}
.wt-boards.big .wt-result-left{font-size:clamp(13px,1.1vw,22px)}
.wt-mini{display:grid;gap:2px;justify-content:start;max-width:100%;width:fit-content;padding:6px;border-radius:8px;background:var(--wt-board)}
.wt-mini-tile{aspect-ratio:1;display:grid;place-items:center;border-radius:4px;background:var(--wt-tile);border:1px solid var(--wt-edge);color:var(--wt-ink);font-weight:800;line-height:1;font-size:min(calc(var(--mini,30px) * .58),calc(52cqw / var(--cols)))}
.wt-mini-tile.bad{box-shadow:inset 0 0 0 2px #D93A3A;text-decoration:underline wavy #D93A3A}

/* imposter: writing words */
.imp-cats{display:flex;flex-wrap:wrap;gap:8px}
.imp-cat{min-height:44px;padding:8px 14px;border-radius:999px;border:1px solid var(--c-control-border);background:transparent;font-size:15px;font-weight:600}
.imp-cat[aria-checked=true]{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-on-accent)}

/* imposter: the card. It turns with the drag and falls back face down on release. */
.imp-cat-lbl{display:block;margin-bottom:2px}
.imp-card{position:relative;flex-shrink:0;width:min(100%,340px);aspect-ratio:3/2;margin:0 auto;perspective:900px;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:grab;border-radius:var(--r-lg)}
.imp-card.held{cursor:grabbing}
.imp-card-inner{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .35s ease}
.imp-card.held .imp-card-inner{transition:none}
.imp-card-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:var(--r-lg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;text-align:center}
.imp-card-back{background:repeating-linear-gradient(45deg,var(--c-accent) 0 12px,var(--c-accent-hover) 12px 24px);color:var(--c-on-accent);border:4px solid var(--c-on-accent)}
.imp-card-back .lbl{color:var(--c-on-accent)}
.imp-card-mark{font-size:56px;font-weight:800;line-height:1}
.imp-card-front{background:var(--c-panel);border:1px solid var(--c-control-border);transform:rotateY(180deg)}
.imp-card-word{font-size:clamp(24px,7vw,36px);font-weight:800;line-height:1.15;overflow-wrap:anywhere}
.imp-card-front.imposter .imp-card-word{color:var(--c-danger);text-transform:uppercase;letter-spacing:.04em}

/* imposter: the word grid (four by four) */
.imp-grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.imp-grid-word{width:100%;min-height:44px;display:grid;place-items:center;padding:4px;border-radius:8px;border:1px solid var(--c-line);background:var(--c-panel);font:inherit;color:inherit;font-size:13px;font-weight:600;line-height:1.15;text-align:center;overflow-wrap:anywhere;hyphens:auto}
.imp-grid-word.pick{border-color:var(--c-accent);background:var(--c-accent-soft)}
.imp-guess{display:flex;flex-direction:column;gap:10px}
.imp-grid.big{gap:clamp(6px,.7vw,14px)}
.imp-grid.big .imp-grid-word{min-height:clamp(44px,6vh,90px);font-size:clamp(15px,1.7vw,34px)}

/* imposter: the vote */
.imp-first{text-align:center;font-weight:700;font-size:17px}
.imp-vote-block{display:flex;flex-direction:column;gap:10px}
.imp-vote-block .section-lbl{margin-bottom:0}
.imp-votes{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.imp-vote{width:100%;min-height:56px;display:flex;align-items:center;gap:12px;padding:8px 14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);font-size:17px;text-align:left}
.imp-vote.picked{border-color:var(--c-accent);background:var(--c-accent-soft)}
.imp-vote-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.imp-mine{font-size:14px;line-height:1.4;color:var(--c-text-muted)}
.imp-mine.in{color:var(--c-accent);font-weight:600}
.imp-status{display:flex;justify-content:center;flex-wrap:wrap;gap:4px 18px;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}

/* imposter: results */
.imp-table{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.imp-row{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);font-size:17px}
.imp-row.imposter{border-color:var(--c-danger)}
.imp-row-text{display:flex;flex-direction:column;gap:2px}
.imp-row-name{font-weight:600;display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px}
.tag.imp-tag{color:var(--c-danger);border-color:var(--c-danger)}
.imp-row-count{white-space:nowrap;font-variant-numeric:tabular-nums}
.imp-earned{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin-top:12px;font-weight:600}
.imp-reveal{font-size:13px}
.imp-foot{display:flex;flex-direction:column;gap:8px;align-items:stretch}
.story-foot+.imp-foot{margin-top:0}
.page.game>.imp-foot:not(.story-foot+.imp-foot){margin-top:auto}
.imp-recap{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.imp-recap-item{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 12px;padding:10px 14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line)}
.imp-recap-item .lbl{grid-column:1/-1}
.imp-recap-word{font-size:18px;overflow-wrap:anywhere}
.imp-recap-who{grid-column:1;display:flex;align-items:center;gap:8px;font-size:14px;color:var(--c-text-muted)}
.imp-recap-item .tag{grid-column:2;grid-row:2/4;white-space:nowrap}
.imp-results.big{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}
.imp-results.big section:first-child{grid-row:auto}
.imp-table.big .imp-row,.imp-results.big .imp-recap-item{font-size:clamp(18px,1.8vw,34px);padding:clamp(10px,1vh,18px) clamp(14px,1.2vw,24px)}
.imp-table.big .small,.imp-results.big .small,.imp-results.big .imp-recap-who{font-size:clamp(13px,1.1vw,22px)}
.imp-results.big .imp-recap-word{font-size:clamp(20px,2vw,40px)}
.imp-results.big .imp-earned{font-size:clamp(16px,1.5vw,30px)}
.imp-results.big .tag{font-size:clamp(11px,.9vw,18px)}

/* imposter: big screen */
.imp-big-players{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(clamp(240px,24vw,480px),1fr));gap:clamp(10px,1vw,20px);width:100%;align-content:start}
.imp-big-player{display:flex;align-items:center;flex-wrap:wrap;gap:clamp(8px,.8vw,16px);padding:clamp(10px,1vw,20px);border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line)}
.imp-big-player.done{border-color:var(--c-accent);color:var(--c-accent)}
.imp-big-name{flex:1;min-width:0;font-size:clamp(18px,1.8vw,36px);font-weight:700;color:var(--c-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* The marks sit on their own line, with room kept for them, so a name is never cut short and tiles don't jump. */
.imp-big-marks{flex-basis:100%;display:flex;gap:6px;flex-wrap:wrap;min-height:clamp(22px,1.8vw,34px)}
.imp-big-marks .tag{font-size:clamp(11px,.9vw,18px)}
.imp-big-tally{flex-basis:100%;display:flex;align-items:center;gap:12px;font-size:clamp(14px,1.3vw,26px);font-variant-numeric:tabular-nums}
.imp-big-tally .progress-track{height:clamp(8px,1vh,16px)}
.imp-big-tally .progress-fill{display:block}

/* imposter: the host's category list */
.imp-list{display:flex;flex-direction:column;gap:10px}
.imp-list-items{list-style:none;margin:0;padding:8px;max-height:260px;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:2px 12px;border:1px solid var(--c-line);border-radius:var(--r-md);background:var(--c-bg-deep)}
.imp-list-item{display:flex;align-items:center;gap:10px;min-height:36px;font-size:14px;cursor:pointer}
.imp-list-item.off{color:var(--c-text-muted);text-decoration:line-through}
.imp-list-item input{width:18px;height:18px;accent-color:var(--c-accent);flex-shrink:0}

/* letter probe: racks of cards */
.pr-word{text-transform:uppercase;letter-spacing:.18em;font-weight:700}
.pr-rack{list-style:none;margin:0;padding:0;display:flex;gap:4px;flex-wrap:nowrap;max-width:100%}
.pr-rack li{flex:0 1 34px;min-width:0}
.pr-card{width:100%;aspect-ratio:5/7;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:3px 0 2px;border-radius:6px;border:1px solid var(--c-control);background:repeating-linear-gradient(45deg,var(--c-raised) 0 5px,var(--c-panel) 5px 10px);color:var(--c-text-muted);font:inherit}
.pr-face{flex:1;display:grid;place-items:center;font-size:18px;font-weight:800;line-height:1}
.pr-value{font-size:9px;font-weight:700;font-variant-numeric:tabular-nums;opacity:.8}
.pr-card.up{background:#F3E3B5;border-color:#B89B5E;color:#111214}
.pr-card.pick{border:2px solid var(--c-accent);background:var(--c-accent-soft);color:var(--c-text);animation:pulse 1.2s ease-in-out infinite}
.pr-card.pick .pr-face{opacity:1}
.pr-racks{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.pr-player{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line)}
.pr-player.turn{border-color:var(--c-accent)}
.pr-player.target{background:var(--c-accent-soft)}
.pr-who{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;min-height:40px}
.pr-name{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:50%}
.pr-score{font-variant-numeric:tabular-nums;white-space:nowrap}
.pr-event{min-height:2.8em;font-weight:600;line-height:1.4}
.pr-keys{display:flex;flex-direction:column;gap:8px;position:sticky;bottom:0;padding:10px 0 calc(6px + env(safe-area-inset-bottom));background:linear-gradient(to top,var(--c-bg) 85%,transparent);z-index:5}
.pr-keyboard{display:flex;flex-direction:column;gap:6px}
.pr-key-row{display:flex;justify-content:center;gap:5px}
.pr-key-row .pr-key{flex:0 0 calc((100% - 45px)/10);min-width:0}
.pr-key{height:44px;border-radius:8px;border:1px solid var(--c-control-border);background:var(--c-panel);font-weight:800;font-size:17px;padding:0}
.pr-key:active{background:var(--c-accent-soft)}
.pr-key.gone{display:grid;place-items:center;border-style:dashed;border-color:var(--c-line);background:transparent;color:var(--c-text-muted);opacity:.45;text-decoration:line-through}
.pr-key-dot{width:100%;font-size:14px}
.pr-key-dot.armed{border-color:var(--c-danger);color:var(--c-danger)}
.pr-racks.big{display:grid;grid-template-columns:repeat(auto-fit,minmax(clamp(320px,30vw,640px),1fr));gap:clamp(10px,1vw,20px);align-content:start}
.pr-racks.big .pr-player{padding:clamp(10px,1vw,20px)}
.pr-racks.big .pr-name,.pr-racks.big .pr-score{font-size:clamp(18px,1.7vw,34px)}
.pr-racks.big .tag{font-size:clamp(11px,.9vw,18px)}
.pr-rack.big{gap:clamp(4px,.4vw,8px)}
.pr-rack.big li{flex-basis:clamp(34px,3.2vw,64px)}
.pr-rack.big .pr-face{font-size:clamp(20px,2.2vw,44px)}
.pr-rack.big .pr-value{font-size:clamp(9px,.8vw,16px)}
.pr-big-title{font-size:clamp(28px,3.6vw,80px)}

/* fake definitions */
.bl-word{font-size:clamp(30px,9vw,44px);font-weight:800;letter-spacing:-.01em;text-align:center;overflow-wrap:anywhere;line-height:1.1}
.bl-word.small{font-size:26px;text-align:left}
.bl-mine{font-size:18px;line-height:1.4}
.bl-knew{color:var(--c-accent);font-weight:600;line-height:1.4}
.bl-options,.bl-reveal{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.bl-option{width:100%;display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;padding:12px 14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);font:inherit;color:inherit;font-size:16px;line-height:1.4;text-align:left}
.bl-option:disabled{cursor:default}
.bl-option.mine{opacity:.6}
.bl-option.picked{border-color:var(--c-accent);background:var(--c-accent-soft)}
.bl-num{flex-shrink:0;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:var(--c-raised);font-weight:800;font-size:14px}
.bl-text{overflow-wrap:anywhere}
.bl-revealed{display:flex;flex-direction:column;gap:4px;padding:12px 14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);font-size:16px;line-height:1.4}
.bl-revealed.real{border-color:var(--c-accent);background:var(--c-accent-soft)}
.bl-revealed.real .lbl{color:var(--c-accent)}
.bl-big-word{text-align:center;font-size:clamp(44px,7vw,150px)}
.bl-options.big{display:grid;grid-template-columns:repeat(auto-fit,minmax(clamp(320px,34vw,760px),1fr));gap:clamp(8px,1vw,18px);width:100%}
.bl-options.big .bl-option{font-size:clamp(17px,1.7vw,34px);padding:clamp(10px,1vw,22px)}
.bl-options.big .bl-num{width:clamp(30px,2.6vw,54px);height:clamp(30px,2.6vw,54px);font-size:clamp(15px,1.4vw,28px)}
.bl-reveal.big .bl-revealed{font-size:clamp(17px,1.6vw,32px);padding:clamp(10px,1vw,20px)}
.bl-reveal.big .small{font-size:clamp(13px,1.1vw,22px)}

/* Shade Hunt */
.sh-grid{display:grid;gap:1px;width:100%;max-width:440px;align-self:center;background:var(--c-bg);border-radius:var(--r-md);overflow:hidden}
.sh-grid.big{max-width:min(1500px,96vw,calc((100dvh - 300px) * 2))}
.sh-cell{position:relative;aspect-ratio:1;display:grid;place-items:center;border:0;padding:0;min-width:0}
.sh-grid.tall .sh-cell{aspect-ratio:auto;height:26px}
button.sh-cell.picked{outline:3px solid var(--c-text);outline-offset:-3px;z-index:1}
.sh-cell.d2{box-shadow:inset 0 0 0 2px rgba(255,255,255,.35)}
.sh-cell.d1{box-shadow:inset 0 0 0 3px rgba(255,255,255,.7)}
.sh-cell.d0{box-shadow:inset 0 0 0 4px #fff,inset 0 0 0 6px #000;z-index:1}
.sh-mark{width:78%;max-width:26px;aspect-ratio:1;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:800;border:2px solid;line-height:1}
.sh-mark.second{border-width:3px;background:transparent}
.sh-mark.mine{background:var(--c-bg);color:var(--c-text);border-color:var(--c-text)}
.sh-grid.big .sh-mark{max-width:44px;font-size:clamp(11px,1vw,20px)}
.sh-swatch{height:96px;border-radius:var(--r-lg);display:flex;align-items:flex-end;justify-content:flex-end;padding:10px 14px;border:2px solid var(--c-line)}
.sh-swatch span{background:rgba(0,0,0,.55);color:#fff;font-weight:800;border-radius:999px;padding:2px 10px;font-size:14px}
.sh-clues{display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;gap:6px 14px;text-align:center}
.page .sh-clues{position:sticky;top:0;z-index:3;width:100%;padding:8px 0;background:var(--c-bg)}
.sh-clues .latest{font-size:clamp(26px,8vw,40px);font-weight:800}
.sh-clues .earlier{font-size:18px;color:var(--c-text-muted)}
.sh-clues.big .latest{font-size:clamp(40px,4.4vw,96px)}
.sh-clues.big .earlier{font-size:clamp(20px,2vw,44px)}
.sh-pick-btn{gap:10px}
.sh-chip{width:24px;height:24px;border-radius:6px;border:2px solid rgba(0,0,0,.4)}

/* Hex Harvest */
.hv-page{gap:12px}
.hv-board{display:block;width:100%;height:auto;max-width:520px;align-self:center;border-radius:var(--r-lg);touch-action:manipulation;user-select:none;-webkit-user-select:none}
.hv-board text{font-family:var(--font);pointer-events:none}
.hv-spot{cursor:pointer}
.hv-hit{fill:transparent;stroke:transparent}
.hv-spot.corner .hv-glow{fill:#fff;stroke:#111;stroke-width:.05;animation:hv-pulse 1.2s ease-in-out infinite}
.hv-spot.edge .hv-glow{stroke:#fff;stroke-width:.13;stroke-linecap:round;stroke-dasharray:.12 .1;animation:hv-pulse 1.2s ease-in-out infinite}
.hv-spot.hex{fill:rgba(255,255,255,.08);stroke:#fff;stroke-width:.07;stroke-dasharray:.14 .1}
.hv-spot.hex.picked{fill:rgba(255,255,255,.3);stroke-dasharray:none;stroke-width:.1}
.hv-spot.corner.picked .hv-glow{fill:#ffd54a;r:.24px;animation:none}
.hv-spot.edge.picked .hv-glow{stroke:#ffd54a;stroke-dasharray:none;stroke-width:.17;animation:none}
@keyframes hv-pulse{50%{opacity:.35}}
.hv-hand{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-md);padding:8px 10px;position:sticky;top:0;z-index:4}
.hv-mypoints{font-size:13px;color:var(--c-text-muted);white-space:nowrap}
.hv-mypoints strong{font-size:20px;color:var(--c-text)}
.hv-cards{display:inline-flex;flex-wrap:wrap;gap:4px;vertical-align:middle}
.hv-chip{display:inline-flex;align-items:center;gap:2px;min-width:34px;height:26px;padding:0 6px;border-radius:7px;font-weight:800;font-size:14px;line-height:1}
.hv-last{display:flex;align-items:center;gap:8px;min-height:28px;margin:-4px 0}
.hv-dice{display:inline-flex;gap:4px}
.hv-die{width:26px;height:26px;border-radius:6px;background:#f6f3ea;color:#222;display:grid;place-items:center;font-weight:800;font-size:15px;box-shadow:0 1px 0 rgba(0,0,0,.4)}
.hv-die.seven{background:#2b2b2f;color:#fff}
.hv-dice.big .hv-die{width:clamp(40px,3.4vw,72px);height:clamp(40px,3.4vw,72px);font-size:clamp(22px,2vw,42px);border-radius:clamp(8px,.7vw,14px)}
.hv-place{display:flex;flex-direction:column;gap:8px}
.hv-row{display:flex;gap:8px;align-items:center}
.hv-row.wrap{flex-wrap:wrap}
.hv-row.three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.hv-row.three .btn{padding:0 6px;font-size:15px}
.hv-row .btn{padding:0 14px}
.hv-turn{display:flex;flex-direction:column;gap:10px}
.hv-tabs .seg-opt[aria-selected=true]{background:var(--c-accent-soft);color:var(--c-accent);box-shadow:0 0 0 1.5px var(--c-accent) inset}
.hv-tabs .seg-opt{padding:6px 8px}
.hv-build{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.hv-build-btn{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:10px;border-radius:var(--r-md);border:1px solid var(--c-control-border);background:var(--c-panel);text-align:left;min-height:72px}
.hv-build-btn.on{border-color:var(--c-accent);box-shadow:0 0 0 2px var(--c-accent) inset}
.hv-build-btn:disabled{opacity:.42;cursor:default}
.hv-build-name{font-weight:700;font-size:15px}
.hv-panel{display:flex;flex-direction:column;gap:10px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-lg);padding:12px}
.hv-incoming{border-color:var(--c-accent)}
.hv-terms{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-weight:600}
.hv-answers{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.hv-answers li{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.hv-small-btn{height:40px;padding:0 12px;font-size:14px}
.hv-who{display:inline-flex;align-items:center;gap:6px;font-weight:700}
.hv-dot{width:12px;height:12px;border-radius:50%;border:2px solid}
.hv-steppers{display:flex;flex-direction:column;gap:6px}
.hv-step-row{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px}
.hv-step{display:flex;flex-direction:column;border:2px solid;border-radius:10px;overflow:hidden}
.hv-step-btn{display:flex;flex-direction:column;align-items:center;gap:2px;border:0;background:transparent;padding:6px 0;font-size:16px}
.hv-step-btn strong{font-size:18px}
.hv-step-less{border:0;border-top:1px solid var(--c-line);background:var(--c-bg-deep);height:30px;font-size:18px;font-weight:700}
.hv-step button:disabled{opacity:.35}
.hv-pick-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.hv-pick-row .lbl{width:100%}
.hv-res{min-width:52px;height:44px;border-radius:10px;border:2px solid transparent;font-weight:800;display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:0 8px}
.hv-res.on{border-color:var(--c-text);box-shadow:0 0 0 2px var(--c-bg) inset}
.hv-res:disabled{opacity:.35}
.hv-devs{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.hv-devs li{display:flex;align-items:center;gap:10px}
.hv-mydev{background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-md);padding:10px 12px}
.hv-mydev summary{cursor:pointer}
.hv-mydev .hv-panel{border:0;padding:10px 0 0;background:transparent}
.hv-players{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.hv-player{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:var(--r-md);background:var(--c-panel);border:2px solid var(--c-line)}
.hv-player.won{box-shadow:0 0 0 2px #ffd54a inset}
.hv-swatch{width:18px;height:18px;border-radius:5px;border:2px solid;flex-shrink:0}
.hv-pname{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.hv-pname strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hv-stats{font-size:12px;line-height:1.3}
.hv-badges{display:flex;flex-wrap:wrap;gap:4px}
.hv-badge{font-size:11px;font-weight:700;padding:1px 6px;border-radius:999px;background:var(--c-accent-soft);color:var(--c-accent)}
.hv-points{display:flex;flex-direction:column;align-items:flex-end;line-height:1}
.hv-points strong{font-size:22px}
.hv-log{display:flex;flex-direction:column;gap:6px}
.hv-log ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--c-text-muted)}
.hv-log li{display:flex;flex-wrap:wrap;align-items:center;gap:4px}
.hv-big .big-head{align-items:center;justify-content:flex-start}
.hv-headline{flex:0 1 auto;font-size:clamp(22px,2.4vw,52px);font-weight:800;margin:0}
.hv-big-body{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.6fr) minmax(280px,1fr);gap:clamp(16px,2vw,40px);align-items:start}
.hv-big-board{display:flex;justify-content:center;min-height:0}
.hv-board.big{max-width:none;width:100%;max-height:calc(100dvh - clamp(130px,12vw,240px))}
.hv-side{display:flex;flex-direction:column;gap:clamp(10px,1.4vh,22px)}
.hv-players.big .hv-player{padding:clamp(8px,1vh,16px) clamp(10px,1vw,20px)}
.hv-players.big .hv-pname strong{font-size:clamp(16px,1.4vw,30px)}
.hv-players.big .hv-stats{font-size:clamp(12px,1vw,22px)}
.hv-players.big .hv-points strong{font-size:clamp(24px,2.2vw,48px)}
.hv-players.big .hv-badge{font-size:clamp(11px,.9vw,20px)}
.hv-players.big .hv-swatch{width:clamp(18px,1.6vw,34px);height:clamp(18px,1.6vw,34px)}
.hv-big .hv-log ul{font-size:clamp(13px,1vw,22px)}
.hv-offer-big .hv-terms{font-size:clamp(16px,1.3vw,28px)}
@media (max-aspect-ratio:1/1),(max-width:800px){.hv-big-body{grid-template-columns:1fr}}

/* On the Dial */
.dl-gauge{width:100%;max-width:440px;align-self:center;display:flex;flex-direction:column;gap:6px}
.dl-gauge.big{max-width:min(900px,62vh)}
.dl-gauge svg{display:block;width:100%;height:auto;touch-action:none}
.dl-gauge svg.turnable{cursor:grab}
.dl-face{fill:var(--c-panel);stroke:var(--c-line);stroke-width:1}
.dl-band{stroke:none}
.dl-band.p2{fill:var(--c-accent-soft)}
.dl-band.p3{fill:var(--c-accent);opacity:.5}
.dl-band.p4{fill:var(--c-accent)}
.dl-needle{stroke-linecap:round}
.dl-needle.mine{stroke:var(--c-text);stroke-width:3}
.dl-needle.other{stroke-width:2;opacity:.9}
.dl-needle-label{font-size:7px;font-weight:800;text-anchor:middle}
.dl-hub{fill:var(--c-text)}
.dl-ends{display:flex;justify-content:space-between;gap:12px;font-weight:700;font-size:15px}
.dl-ends span:last-child{text-align:right}
.dl-gauge.big .dl-ends{font-size:clamp(18px,1.8vw,38px)}
.dl-range{width:100%;accent-color:var(--c-accent);height:36px}
.dl-clue{font-size:clamp(26px,8vw,40px);font-weight:800;text-align:center;line-height:1.15;overflow-wrap:anywhere}
.dl-clue.big{font-size:clamp(40px,5vw,110px)}

/* Then & Now */
.tl-moment{font-size:clamp(24px,7vw,34px);font-weight:800;line-height:1.15;text-align:center;overflow-wrap:anywhere;padding:18px 16px;border-radius:var(--r-lg);background:var(--c-panel);border:2px dashed var(--c-accent)}
.tl-moment.big{font-size:clamp(34px,4.4vw,96px);padding:clamp(16px,2vw,40px) clamp(20px,3vw,60px);align-self:center;max-width:min(1600px,92vw)}
.tl-line{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;width:100%}
.tl-line.big{flex-direction:row;flex-wrap:wrap;justify-content:center;gap:clamp(6px,.7vw,14px)}
.tl-card{display:flex;align-items:baseline;gap:12px;padding:10px 14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);line-height:1.3}
.tl-card.fresh{border-color:var(--c-accent);background:var(--c-accent-soft);animation:pop .4s ease-out}
.tl-date{flex-shrink:0;min-width:5.5em;font-weight:800;color:var(--c-accent);font-variant-numeric:tabular-nums}
.tl-title{overflow-wrap:anywhere}
.tl-line.big .tl-card{flex-direction:column;gap:4px;width:clamp(130px,9vw,210px);height:100%;padding:clamp(8px,.7vw,14px);font-size:clamp(12px,.9vw,18px)}
.tl-more{align-self:center;padding:4px 10px}
.tl-line.big .tl-date{min-width:0;font-size:clamp(18px,1.6vw,34px)}
.tl-spot{width:100%;min-height:40px;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:var(--r-md);border:1px dashed var(--c-control-border);background:transparent;color:var(--c-text-muted);font-weight:700;font-size:14px}
.tl-spot.picked{border-style:solid;border-color:var(--c-accent);background:var(--c-accent-soft);color:var(--c-accent);min-height:52px}
.tl-place-bar{position:sticky;bottom:0;width:100%;padding:12px 0 calc(4px + env(safe-area-inset-bottom));background:linear-gradient(to top,var(--c-bg) 70%,transparent);display:flex;flex-direction:column}
.tl-mine{font-size:20px;font-weight:700}
.tl-year-row{display:flex;gap:10px;align-items:stretch}
.tl-year{flex:1;font-size:24px;font-weight:700;letter-spacing:.06em;font-variant-numeric:tabular-nums}
.tl-era{flex-shrink:0}
.tl-option-year{font-size:20px;font-weight:800;font-variant-numeric:tabular-nums;min-width:4.5em}
.tl-bets{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(clamp(220px,18vw,420px),1fr));gap:clamp(8px,1vw,18px);width:100%}
.tl-bet{display:flex;flex-direction:column;gap:4px;padding:clamp(10px,1vw,22px);border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);font-size:clamp(15px,1.3vw,26px)}
.tl-bets.big .tl-option-year{font-size:clamp(28px,2.8vw,60px)}
.tl-answer{display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;padding:14px;border-radius:var(--r-lg);background:var(--c-accent-soft);border:1px solid var(--c-accent)}
.tl-answer-date{font-size:clamp(34px,10vw,52px);font-weight:800;color:var(--c-accent);line-height:1}
.tl-answer-title{font-size:18px;font-weight:700;overflow-wrap:anywhere}
.tl-answer.big{align-self:center;padding:clamp(12px,1.4vw,28px) clamp(24px,3vw,60px)}
.tl-answer.big .tl-answer-date{font-size:clamp(54px,6vw,140px)}
.tl-answer.big .tl-answer-title{font-size:clamp(22px,2vw,44px)}
.tl-guesses{list-style:none;margin:0 0 18px;padding:0;display:flex;flex-direction:column;gap:8px}
.tl-guess{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);font-size:16px}
.tl-guess.scored{border-color:var(--c-accent)}
.tl-guess .grow{display:flex;flex-direction:column;gap:2px;min-width:0}
.tl-guesses.big .tl-guess{font-size:clamp(16px,1.4vw,30px);padding:clamp(8px,.8vw,18px)}
.tl-guesses.big .small{font-size:clamp(13px,1.05vw,22px)}

/* who wrote that? */
.th-prompt{font-size:clamp(24px,7vw,34px);font-weight:800;line-height:1.2;text-align:center;overflow-wrap:anywhere}
.th-prompt.small{font-size:18px;text-align:left;color:var(--c-text-muted)}
.th-suspects{display:flex;flex-wrap:wrap;gap:8px}
.th-suspect{flex:1 1 40%;height:48px;justify-content:flex-start;padding:0 12px;overflow:hidden;background:var(--c-panel)}
.th-big-prompt{text-align:center;font-size:clamp(34px,5vw,104px)}
.th-roster{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:clamp(8px,.8vw,16px)}
.th-seat{display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:var(--c-panel);border:1px solid var(--c-line);font-size:clamp(15px,1.4vw,28px);font-weight:600}
.th-seat.turn{border-color:var(--c-accent)}
.th-seat.out{opacity:.5}

/* ---------- Cover Names: teams, the table of words, the clue ---------- */
.cn-page,.cn-big{--cn-red:#d9483b;--cn-blue:#3b82d9;--cn-neutral:#c9bd9c;--cn-assassin:#17181c}
.cn-teams{display:grid;grid-template-columns:1fr 1fr;gap:10px;--cn-red:#d9483b;--cn-blue:#3b82d9}
.cn-team{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);border-top:4px solid var(--cn-red);min-width:0}
.cn-team.blue{border-top-color:var(--cn-blue)}
.cn-team-name{margin:0;font-size:16px;font-weight:800}
.cn-members{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.cn-members li{display:flex;align-items:center;gap:8px;min-width:0}
.cn-members li.me .score-name{text-decoration:underline}
.cn-setup-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.cn-teams.big{gap:clamp(16px,2.4vw,48px);flex:1;min-height:0;align-items:start}
.cn-team.big{padding:clamp(14px,1.6vw,32px);gap:clamp(8px,1vw,20px);border-top-width:clamp(5px,.5vw,10px)}
.cn-team.big .cn-team-name{font-size:clamp(20px,2.2vw,44px)}
.cn-team.big li{font-size:clamp(16px,1.6vw,32px);font-weight:600}
.cn-tally{display:flex;gap:8px}
.cn-count{flex:1;display:flex;align-items:baseline;justify-content:center;gap:6px;padding:8px 10px;border-radius:var(--r-md);background:var(--cn-red);color:#fff;font-weight:700;opacity:.55}
.cn-count.blue{background:var(--cn-blue)}
.cn-count.turn{opacity:1;box-shadow:0 0 0 2px #fff inset}
.cn-count strong{font-size:22px;line-height:1}
.cn-tally.big{gap:clamp(8px,1vw,20px)}
.cn-tally.big .cn-count{flex:none;padding:clamp(8px,.8vw,16px) clamp(16px,1.8vw,36px);font-size:clamp(16px,1.5vw,30px)}
.cn-tally.big .cn-count strong{font-size:clamp(26px,2.8vw,58px)}
.cn-clue{margin:0;padding:10px 12px;border-radius:var(--r-md);background:var(--cn-red);color:#fff;text-align:center;font-size:22px;font-weight:800;letter-spacing:.04em;overflow-wrap:anywhere}
.cn-clue.blue{background:var(--cn-blue)}
.cn-clue.big{display:inline-block;padding:clamp(8px,.9vw,18px) clamp(20px,2.4vw,48px);font-size:clamp(28px,3.6vw,76px)}
.cn-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
.cn-card{position:relative;display:grid;place-items:center;min-height:52px;padding:4px 2px;border:0;border-radius:8px;background:#f4efe2;color:#17181c;font:inherit;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation}
button.cn-card{cursor:pointer}
.cn-word{position:relative;font-size:clamp(8.5px,2.5vw,14px);font-weight:800;text-transform:uppercase;line-height:1.1;text-align:center;white-space:nowrap}
/* Held to pick: the card fills from the left for as long as the hold takes. */
button.cn-card::before{content:"";position:absolute;inset:0;background:var(--c-accent);transform:scaleX(0);transform-origin:left}
button.cn-card.holding::before{transform:scaleX(1);transition:transform .8s linear}
button.cn-card.armed{box-shadow:0 0 0 3px var(--c-accent) inset}
/* What a word is, for a spymaster (a band of colour) and once it is picked (the whole card). A shape as well as a colour. */
.cn-card.key{box-shadow:0 -7px 0 var(--cn-neutral) inset}
.cn-card.key.red{box-shadow:0 -7px 0 var(--cn-red) inset}
.cn-card.key.blue{box-shadow:0 -7px 0 var(--cn-blue) inset}
.cn-card.key.assassin{box-shadow:0 -7px 0 var(--cn-assassin) inset;background:#b9b3a6}
.cn-card.key::after,.cn-card.up::after{position:absolute;top:1px;right:3px;font-size:9px;line-height:1}
.cn-card.red::after{content:"◆"}
.cn-card.blue::after{content:"●"}
.cn-card.assassin::after{content:"✖"}
.cn-card.key.red::after{color:var(--cn-red)}
.cn-card.key.blue::after{color:var(--cn-blue)}
.cn-card.up{background:var(--cn-neutral);color:#4a4534}
.cn-card.up.red{background:var(--cn-red);color:#fff}
.cn-card.up.blue{background:var(--cn-blue);color:#fff}
.cn-card.up.assassin{background:var(--cn-assassin);color:#fff;box-shadow:0 0 0 2px #fff inset}
.cn-card.up .cn-word{opacity:.85}
.cn-grid.over .cn-card.key{opacity:.75}
.cn-actions{display:flex;flex-direction:column;gap:8px}
.cn-clue-row{display:flex;gap:8px}
.cn-clue-row .input{min-width:0}
.cn-count-pick{flex:0 0 76px;text-align:center}
.cn-big{height:100dvh;min-height:0}
.cn-big-status{display:flex;align-items:center;justify-content:space-between;gap:clamp(12px,2vw,40px);flex-wrap:wrap}
.cn-headline{margin:0;font-size:clamp(24px,3vw,64px);font-weight:800;letter-spacing:-.01em}
.cn-headline.red{color:#ff8a7e}
.cn-headline.blue{color:#86b8ff}
.cn-grid.big{flex:1;min-height:0;grid-template-rows:repeat(5,minmax(0,1fr));gap:clamp(6px,.8vw,16px)}
.cn-grid.big .cn-card{min-height:0;border-radius:clamp(8px,.9vw,18px)}
.cn-grid.big .cn-word{font-size:clamp(14px,2.2vw,46px)}
.cn-grid.big .cn-card.key::after,.cn-grid.big .cn-card.up::after{font-size:clamp(12px,1.2vw,24px);top:.3em;right:.5em}
.cn-grid.big .cn-card.key{box-shadow:0 clamp(-18px,-1vw,-8px) 0 var(--cn-neutral) inset}
.cn-grid.big .cn-card.key.red{box-shadow:0 clamp(-18px,-1vw,-8px) 0 var(--cn-red) inset}
.cn-grid.big .cn-card.key.blue{box-shadow:0 clamp(-18px,-1vw,-8px) 0 var(--cn-blue) inset}
.cn-grid.big .cn-card.key.assassin{box-shadow:0 clamp(-18px,-1vw,-8px) 0 var(--cn-assassin) inset}
/* The join QR sits in the bottom left corner of the big screen. */
.cn-big-event{min-height:clamp(96px,9.2vw,184px);padding-left:clamp(170px,15vw,300px);justify-content:center}

/* ---------- In Sync: numbered cards, the pile, lives and stars, and the callout for a mistake ---------- */
.md-card{display:inline-grid;place-items:center;aspect-ratio:5/7;width:64px;border-radius:10px;background:#f4efe2;color:#17181c;font-weight:800;font-size:26px;font-variant-numeric:tabular-nums;border:0;box-shadow:0 2px 0 rgba(0,0,0,.35),0 0 0 1px rgba(0,0,0,.12)}
.md-card.empty{width:auto;aspect-ratio:auto;padding:18px 22px;background:transparent;color:var(--c-text-muted);font-size:16px;font-weight:600;box-shadow:0 0 0 1.5px var(--c-control) inset}
.md-card.low{background:#ffd9cc;color:#8a2a0c}
.md-page{gap:14px}
.md-stock{display:flex;align-items:center;justify-content:space-between;gap:16px}
.md-lives,.md-stars{display:flex;gap:5px;align-items:center;min-height:30px}
.md-life{display:grid;place-items:center;width:22px;height:30px;border-radius:5px;background:#f4efe2;color:#d2362a;font-style:normal;font-size:15px;line-height:1}
.md-life.gone{animation:md-drop 1.1s ease-in forwards}
.md-star{font-style:normal;font-size:24px;line-height:1;color:#f3c63f}
.md-stock.big .md-life{width:clamp(30px,2.6vw,56px);height:clamp(42px,3.6vw,78px);border-radius:8px;font-size:clamp(20px,1.8vw,40px)}
.md-stock.big .md-star{font-size:clamp(30px,2.8vw,60px)}
.md-stock.big{gap:clamp(16px,2vw,40px)}
@keyframes md-drop{0%{transform:none;opacity:1}25%{transform:rotate(-14deg) scale(1.25)}100%{transform:translateY(60px) rotate(40deg) scale(.6);opacity:0}}
.md-top{display:flex;flex-direction:column;align-items:center;gap:6px}
.md-top .md-card.on-pile{width:96px;font-size:42px;animation:md-land .28s ease-out}
@keyframes md-land{from{transform:translateY(-26px) scale(1.25) rotate(-6deg);opacity:.3}to{transform:none;opacity:1}}
.md-banner{display:flex;flex-direction:column;gap:4px;margin:0;padding:12px 14px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);text-align:center;font-weight:600}
.md-banner.bad{border-color:#d2362a;background:rgba(210,54,42,.16);animation:md-shake .5s}
.md-banner.good{border-color:#f3c63f;background:rgba(243,198,63,.12)}
.md-banner.big{font-size:clamp(20px,2.2vw,44px);padding:clamp(12px,1.4vw,28px) clamp(20px,2.4vw,48px)}
@keyframes md-shake{10%,50%,90%{transform:translateX(-7px)}30%,70%{transform:translateX(7px)}}
.md-hand{display:flex;flex-direction:column;gap:10px;margin-top:auto}
.md-cards{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:center;gap:8px}
.md-card.play{width:118px;font-size:52px;background:var(--c-accent);color:var(--c-on-accent);cursor:pointer;touch-action:manipulation}
.md-card.play:disabled{opacity:.5}
.md-card.play:active:not(:disabled){transform:translateY(3px)}
.md-card.held{width:56px;font-size:22px;opacity:.8}
.md-star-ask{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
.md-star-ask .btn.on{border-color:#f3c63f;color:#f3c63f}
.md-summary{margin:0;font-weight:700;text-align:center;font-size:18px}
/* big screen */
.md-big{height:100dvh;min-height:0}
.md-big.oops{animation:md-flash .6s}
@keyframes md-flash{0%{background:#5a1712}100%{background:transparent}}
.md-table{position:relative;flex:1;min-height:0;display:grid;place-items:center}
.md-empty{margin:0;font-size:clamp(22px,2.6vw,52px);font-weight:700;color:var(--c-text-muted);text-align:center}
.md-pile{list-style:none;margin:0;padding:0;display:flex;align-items:center;justify-content:center;gap:clamp(8px,1.2vw,26px)}
.md-thrown{display:flex;flex-direction:column;align-items:center;gap:8px;transform:rotate(var(--tilt));opacity:.55}
.md-thrown .md-card{width:clamp(56px,7vw,150px);font-size:clamp(24px,3vw,66px);border-radius:clamp(8px,.9vw,18px)}
.md-thrown.newest{opacity:1;animation:md-land .3s ease-out}
.md-thrown.newest .md-card{width:clamp(110px,15vw,330px);font-size:clamp(52px,7.2vw,160px);border-radius:clamp(12px,1.4vw,28px);box-shadow:0 10px 40px rgba(0,0,0,.5)}
.md-thrown.wrong .md-card{background:#ffd9cc;color:#8a2a0c;box-shadow:0 0 0 clamp(4px,.4vw,8px) #d2362a,0 10px 40px rgba(0,0,0,.5)}
.md-thrower{display:flex;align-items:center;gap:8px;font-size:clamp(14px,1.5vw,30px);font-weight:700;min-height:36px}
.md-oops{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(8px,1.4vh,22px);background:rgba(17,18,20,.97);border-radius:var(--r-lg);text-align:center;animation:md-pop .25s ease-out}
.md-oops.star{background:rgba(17,18,20,.95)}
.md-oops.inline{position:static;background:transparent;animation:none;padding:clamp(8px,1vh,18px) 0}
.md-oops.inline .md-oops-title{font-size:clamp(28px,3.6vw,80px)}
.md-big .big-head{align-self:stretch}
@keyframes md-pop{from{transform:scale(.92);opacity:0}to{transform:none;opacity:1}}
.md-oops-title{margin:0;font-size:clamp(40px,6.4vw,140px);font-weight:800;letter-spacing:-.02em;color:#ff7a45;animation:md-shake .5s .1s}
.md-oops.star .md-oops-title{color:#f3c63f}
.md-oops-who{margin:0;font-size:clamp(18px,2vw,42px);font-weight:700}
.md-caught{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;justify-content:center;gap:clamp(12px,2vw,44px)}
.md-caught li{display:flex;flex-direction:column;align-items:center;gap:6px;opacity:0;animation:md-point .45s ease-out forwards}
@keyframes md-point{0%{transform:translateY(30px) scale(.7);opacity:0}70%{transform:translateY(-6px) scale(1.08);opacity:1}100%{transform:none;opacity:1}}
.md-caught-face{display:grid;place-items:center;border-radius:50%;box-shadow:0 0 0 4px #ff7a45,0 0 40px rgba(255,122,69,.7);animation:md-wobble .5s ease-in-out 3 .7s}
.md-oops.star .md-caught-face{box-shadow:0 0 0 3px #f3c63f;animation:none}
@keyframes md-wobble{25%{transform:rotate(-12deg)}75%{transform:rotate(12deg)}}
.md-caught-name{font-size:clamp(16px,1.7vw,34px);font-weight:800}
.md-caught-cards{display:flex;gap:6px}
.md-caught-cards .md-card{width:clamp(40px,3.6vw,76px);font-size:clamp(18px,1.7vw,36px)}
.md-oops-life{display:flex;align-items:center;gap:12px;margin:0;font-size:clamp(16px,1.6vw,32px);font-weight:700;color:var(--c-text-muted)}
.md-life.gone.big{width:clamp(26px,2.2vw,46px);height:clamp(36px,3vw,64px);font-size:clamp(18px,1.5vw,32px);animation:md-crack 1.2s ease-in .5s forwards}
@keyframes md-crack{0%{transform:none;opacity:1}30%{transform:rotate(-18deg) scale(1.3)}100%{transform:translateY(40px) rotate(60deg) scale(.5);opacity:0}}
.md-votes{justify-content:center;color:#f3c63f}
/* The join QR sits in the bottom left corner of the big screen. */
.md-seats{list-style:none;margin:0;padding:0 0 0 clamp(170px,15vw,300px);display:flex;flex-wrap:wrap;justify-content:center;gap:clamp(8px,1vw,20px)}
.md-seat{position:relative;display:flex;align-items:center;gap:10px;padding:8px 14px;border-radius:999px;background:var(--c-panel);border:1px solid var(--c-line);font-size:clamp(14px,1.3vw,26px);font-weight:700}
.md-seat.out{opacity:.45}
.md-seat.caught{border-color:#ff7a45;animation:md-shake .5s}
.md-seat.star{border-color:#f3c63f}
.md-seat-star{color:#f3c63f}
.md-backs{display:flex;gap:3px}
.md-backs i{display:block;width:clamp(10px,.9vw,18px);height:clamp(14px,1.3vw,26px);border-radius:3px;background:linear-gradient(135deg,#ff7a45,#b8431a)}

/* ---------- Pinpoint: the map, the place to find, and the answer ---------- */
.map-page{height:100dvh;min-height:0;overflow:hidden}
.map-box{position:relative;flex:1 1 auto;min-height:220px;border-radius:var(--r-lg);overflow:hidden;background:#12202e;box-shadow:0 0 0 1px var(--c-line)}
.map-box.short{flex:0 0 auto;height:min(52dvh,440px)}
.map-box .wm,.map-box .wm-canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.map-loading{position:absolute;inset:0;display:grid;place-items:center;margin:0;pointer-events:none}
.wm-zooms{position:absolute;right:10px;bottom:10px;display:flex;flex-direction:column;gap:6px}
.wm-zoom{width:46px;height:46px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(17,18,20,.82);color:#fff;font-size:24px;font-weight:600;line-height:1;cursor:pointer}
.map-prompt{display:flex;flex-direction:column;gap:2px;min-width:0}
.map-title{font-size:clamp(22px,6vw,30px);font-weight:800;line-height:1.15;overflow-wrap:anywhere}
.map-detail{font-size:15px}
.map-clue{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;font-size:14px;color:var(--c-accent);margin-bottom:4px}
.map-prompt.big .map-clue{justify-content:center;font-size:16px}
.map-big .map-prompt.big .map-clue{justify-content:flex-start;font-size:clamp(16px,1.6vw,32px)}
.map-out{margin:0;font-weight:600;text-align:center}
.map-team{margin:0;font-size:14px}
.team-row .team-main{display:flex;flex-direction:column;gap:4px;min-width:0}
.team-faces{display:flex;flex-wrap:wrap;gap:4px}
.team-preview{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.map-picks{display:flex;flex-direction:column;gap:8px}
.map-pick{display:flex;align-items:center;gap:10px;justify-content:flex-start;min-height:52px}
.map-image{height:60px;width:auto;max-width:100%;object-fit:contain;align-self:flex-start;border-radius:4px;border:1px solid var(--c-line);background:var(--c-raised)}
.map-prompt.big .map-image{height:min(28vh,200px);align-self:center}
.map-big .map-prompt.big .map-image{height:clamp(120px,22vh,320px);align-self:flex-start}
.map-prompt.big{flex:1;align-items:center;justify-content:center;text-align:center;gap:10px}
.map-prompt.big .map-title{font-size:clamp(30px,9vw,54px)}
.map-prompt.big .map-detail{font-size:18px}
.map-opens{text-align:center;margin:0 0 12px;font-weight:600}
.map-foot{display:flex;flex-direction:column;gap:8px;padding-bottom:env(safe-area-inset-bottom)}
.map-status{display:flex;align-items:center;justify-content:center;gap:8px;margin:0;font-weight:700}
.map-mine{margin:0;font-weight:700}
.map-guesses{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.map-guess{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line)}
.map-guess.me{border-color:var(--c-accent)}
.map-guesses.big .map-guess{font-size:clamp(15px,1.3vw,26px);padding:clamp(6px,.7vh,12px) clamp(10px,1vw,18px)}
/* A phone on its side: the map takes the full height on the right, the place to find and the button sit beside it. */
@media (orientation:landscape) and (max-height:520px){
  .map-page:not(.open){height:auto;min-height:100dvh;overflow:visible}
  .map-page.open{display:grid;grid-template-columns:minmax(190px,34%) minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto auto;column-gap:12px;row-gap:8px;padding-top:max(8px,env(safe-area-inset-top));padding-bottom:max(8px,env(safe-area-inset-bottom))}
  .map-page.open>*{grid-column:1;min-width:0}
  .map-page.open>.map-box{grid-column:2;grid-row:1 / -1;min-height:0}
  .map-page.open>.map-foot,.map-page.open>p{grid-row:4}
  .map-page.open>.imp-foot{grid-row:5}
  .map-page.open .map-title{font-size:20px}
  .map-page.open .btn.big{min-height:48px}
  .map-box.short{height:min(70dvh,440px)}
}
.map-big{height:100dvh;min-height:0}
.map-big .map-prompt.big{flex:0 0 auto;align-items:flex-start;text-align:left;gap:4px}
.map-big .map-prompt.big .lbl{font-size:clamp(14px,1.3vw,26px)}
.map-big .map-prompt.big .map-title{font-size:clamp(34px,4.6vw,96px)}
.map-big .map-prompt.big .map-detail{font-size:clamp(18px,1.8vw,36px)}
/* The join QR sits in the bottom left corner of the big screen. */
.map-big-foot{display:flex;align-items:center;gap:clamp(12px,2vw,32px);padding-left:clamp(170px,15vw,300px);min-height:clamp(48px,5vw,96px)}
.map-big-foot .progress{flex:1}
.map-big-split{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.9fr) minmax(0,1fr);gap:clamp(16px,2.2vw,44px)}
.map-big-split .map-box{min-height:0}
.map-side{display:flex;flex-direction:column;gap:clamp(8px,1.2vh,18px);min-height:0;overflow:hidden}
.map-side .score-row{font-size:clamp(15px,1.3vw,26px);padding:clamp(6px,.7vh,12px) clamp(10px,1vw,18px)}
.map-side .lbl{font-size:clamp(12px,1vw,20px)}
@media (max-aspect-ratio:1/1),(max-width:800px){.map-big-split{grid-template-columns:1fr;grid-template-rows:minmax(0,1.4fr) minmax(0,1fr)}}

/* ---------- Patchwork: a sheet of squares, the rating, and its score ---------- */
.pw-sheet{display:grid;grid-template-columns:repeat(var(--pc),1fr);width:min(100%,max(260px,calc((100dvh - 320px) * var(--pc) / var(--pr))));align-self:center;flex-shrink:0;background:#fff;border-radius:var(--r-lg);overflow:hidden;box-shadow:0 0 0 1px var(--c-line)}
.pw-sheet.big{width:min(100%,calc((100dvh - clamp(260px,34vh,460px)) * var(--pc) / var(--pr)));justify-self:center;align-self:start}
.pw-cell{position:relative;aspect-ratio:1;background:#fff;box-shadow:inset 0 0 0 .5px rgba(0,0,0,.14)}
.pw-cell .pw-drawing{border-radius:0}
.pw-cell.now{z-index:1;outline:3px solid var(--c-accent);outline-offset:-3px}
.pw-artist{position:absolute;left:4px;bottom:4px;max-width:calc(100% - 8px);padding:2px 6px;border-radius:6px;background:rgba(20,21,24,.78);color:#fff;font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pw-sheet.big .pw-artist{font-size:clamp(12px,1.1vw,22px);padding:.15em .5em;left:.4em;bottom:.4em}
.pw-rate{display:flex;gap:4px;margin:0 -12px}
.pw-rate-btn{flex:1;height:52px;padding:0;border-radius:var(--r-md);border:1px solid var(--c-control);background:var(--c-raised);color:var(--c-text-muted);font-size:26px;line-height:1;cursor:pointer}
.pw-rate-btn.zero{font-size:18px;font-weight:700}
.pw-rate-btn.on{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-on-accent)}
.pw-stars{font-size:28px;letter-spacing:2px;line-height:1;background:linear-gradient(90deg,var(--c-accent) var(--pct),var(--c-control) var(--pct));-webkit-background-clip:text;background-clip:text;color:transparent}
.pw-average{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0;font-weight:700}
.pw-author{display:flex;align-items:center;gap:8px;margin:0;color:var(--c-text-muted);font-weight:600}
.pw-score{display:flex;flex-direction:column;gap:14px}
.pw-score .imp-earned{margin-top:0}
.pw-score.big{font-size:clamp(16px,1.5vw,30px)}
.pw-score.big .pw-stars{font-size:clamp(32px,3.4vw,72px)}
.pw-score.big .score-row{font-size:clamp(16px,1.5vw,30px);padding:clamp(8px,.8vh,14px) clamp(12px,1vw,20px)}
.pw-score.big .lbl{font-size:clamp(12px,1vw,20px)}
.pw-big{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:clamp(16px,2.5vw,48px);align-items:start}
.pw-side{display:flex;flex-direction:column;gap:clamp(12px,1.6vh,24px)}
.pw-side-title{font-size:clamp(24px,2.6vw,56px);font-weight:800;margin:0}
@media (max-aspect-ratio:1/1),(max-width:800px){.pw-big{grid-template-columns:1fr}}

/* Tile Towns */
.tt-page{gap:12px}
.tt-map{position:relative;width:100%;border-radius:var(--r-lg);overflow:hidden;box-shadow:0 0 0 1px var(--c-line);touch-action:none;user-select:none;-webkit-user-select:none}
.tt-map svg{display:block;width:100%;height:100%}
.tt-map.pannable svg{cursor:grab}
.tt-phone-map{height:clamp(240px,50dvh,520px);flex-shrink:0}
.tt-phone-map.tt-mini{height:clamp(200px,38dvh,420px)}
.tt-phone-map.tt-focus{height:clamp(200px,34dvh,380px)}
.tt-spot{fill:rgba(255,255,255,.1);stroke-width:3;stroke-dasharray:7 6;cursor:pointer}
.tt-spot.on{fill:rgba(255,244,184,.32);stroke-width:5;stroke-dasharray:none;animation:tt-glow 1.6s ease-in-out infinite}
@keyframes tt-glow{50%{fill:rgba(255,244,184,.12)}}
.tt-target{cursor:pointer;outline:none}
.tt-control{cursor:pointer;outline:none}
.tt-control circle{fill:rgba(20,21,24,.86);stroke:rgba(255,255,255,.7)}
.tt-control .icon{color:#fff;stroke-width:2.4}
.tt-control.primary circle{fill:var(--c-accent);stroke:#fff}
.tt-control.primary .icon{color:var(--c-on-accent)}
.tt-control[aria-disabled]{cursor:default;opacity:.4}
.tt-control:focus-visible circle,.tt-target:focus-visible circle{stroke:#fff;stroke-width:4}
.tt-zoom{position:absolute;right:8px;top:8px;display:flex;flex-direction:column;gap:6px}
.tt-zoom .btn{width:40px;height:40px;min-height:0;padding:0;display:grid;place-items:center;border-radius:12px;background:rgba(20,21,24,.78);color:#fff;border:1px solid rgba(255,255,255,.25)}
.tt-zoom .btn:disabled{opacity:.45}
.tt-card{display:inline-block;flex:none;border-radius:6px;overflow:hidden;box-shadow:0 0 0 2px var(--c-line),0 6px 18px rgba(0,0,0,.35)}
.tt-card img{display:block;transition:transform .2s ease}
.tt-drawn{display:flex;align-items:center;gap:14px}
.tt-drawn-text{display:flex;flex-direction:column;gap:6px;align-items:flex-start;min-width:0}
.tt-drawn .waiting{margin:0;text-align:left}
.tt-last-line{margin:0;padding:8px 12px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line)}
.tt-choices{display:flex;flex-wrap:wrap;gap:6px}
.tt-choice{gap:6px;min-height:40px;padding:4px 12px 4px 8px;font-size:15px;font-weight:600}
.tt-choice.on{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-on-accent)}
.tt-confirm{display:grid;grid-template-columns:auto 1fr;gap:10px}
.tt-piece-icon{flex:none;display:block}
.tt-seats{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.tt-seat{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line)}
.tt-seat .grow{display:flex;flex-direction:column;min-width:0}
.tt-seat.now{border-color:var(--c-accent);background:var(--c-accent-soft)}
.tt-seats.big .tt-seat{padding:clamp(8px,1vh,16px) clamp(12px,1vw,20px);font-size:clamp(16px,1.4vw,30px)}
.tt-seats.big .small{font-size:clamp(12px,1vw,20px)}
.tt-preview{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:4px 0 8px}
.big-game.tt-big{height:100dvh}
.tt-big-turn{display:flex;align-items:center;gap:clamp(12px,1.2vw,24px);padding:clamp(8px,1vh,16px);border-radius:var(--r-lg);background:var(--c-panel);border:1px solid var(--c-line)}
.tt-big-turn-text{display:flex;align-items:center;gap:10px;min-width:0}
.tt-big-body{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) clamp(260px,24vw,480px);gap:clamp(14px,1.6vw,32px)}
.tt-big-map{height:100%;min-height:300px}
.tt-big-side{display:flex;flex-direction:column;gap:12px;min-height:0;overflow:auto}
.tt-results{display:flex;flex-direction:column;gap:16px}
.tt-results.big{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) clamp(300px,28vw,560px);gap:clamp(14px,1.6vw,32px)}
.tt-results .score-row .grow{display:flex;flex-direction:column;min-width:0}
.tt-results.big .score-row{font-size:clamp(16px,1.5vw,30px)}
.tt-end ul{margin:6px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:4px}
.tt-end summary{cursor:pointer}
@media (max-aspect-ratio:1/1),(max-width:800px){.tt-big-body,.tt-results.big{grid-template-columns:1fr}.tt-big-map{height:60dvh}}
.colour-pick{border:0;margin:4px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
.colour-pick p{margin:0}
.colour-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(40px,1fr));gap:8px}
.colour-swatch{aspect-ratio:1;min-height:40px;border-radius:50%;border:2px solid rgba(0,0,0,.25);display:grid;place-items:center;font-weight:700;font-size:15px;cursor:pointer;padding:0}
.colour-swatch.on{outline:3px solid var(--c-accent);outline-offset:3px}
.colour-swatch.taken{opacity:.35;cursor:not-allowed}
.tt-glow{animation:tt-pulse 1.8s ease-in-out infinite}
@keyframes tt-pulse{50%{opacity:.55}}
@media (prefers-reduced-motion:reduce){.tt-glow{animation:none}}
.tt-full{position:fixed;inset:0;overflow:hidden;background:var(--c-bg)}
.tt-full-map{position:absolute;inset:0;height:100%;border-radius:0;box-shadow:none}
.tt-full .tt-zoom{top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right))}
.tt-hud{position:absolute;z-index:2;pointer-events:none;top:max(8px,env(safe-area-inset-top));left:max(8px,env(safe-area-inset-left));width:min(340px,calc(100vw - 76px));display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.tt-hud-card,.tt-hud-panel{pointer-events:auto}
.tt-hud-card{display:flex;flex-direction:column;gap:2px;max-width:100%;text-align:left;padding:8px 10px;border-radius:var(--r-md);background:rgba(20,21,24,.84);color:#fff;border:1px solid rgba(255,255,255,.22);font:inherit;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.tt-hud-turn{display:flex;align-items:center;gap:8px;min-width:0}
.tt-hud-turn strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tt-hud-line{opacity:.92}
.tt-hud-panel{align-self:stretch;max-height:min(62dvh,560px);overflow:auto;padding:8px;border-radius:var(--r-md);background:var(--c-panel);border:1px solid var(--c-line);box-shadow:0 10px 28px rgba(0,0,0,.45)}
.tt-tabs{display:flex;gap:4px;margin-bottom:8px}
.tt-tab{flex:1;min-height:36px;padding:0 8px;border-radius:10px;border:1px solid var(--c-line);background:transparent;color:inherit;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.tt-tab[aria-selected=true]{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-on-accent)}
.tt-tab-body p{margin:0}
.tt-tab-body .scoring-note{margin-top:8px}
.tt-menu{display:flex;flex-direction:column;align-items:stretch;gap:8px}
.tt-tray{position:absolute;z-index:1;left:0;right:0;bottom:0;display:flex;flex-direction:column;gap:6px;padding:28px max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));background:linear-gradient(to top,rgba(20,21,24,.88),rgba(20,21,24,.66) 65%,transparent);color:#fff;pointer-events:none}
.tt-tray .tt-choices,.tt-tray .tt-hand-strip,.tt-tray .tt-powers{pointer-events:auto}
.tt-powers{display:flex;flex-wrap:wrap;gap:6px}
.tt-power{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:4px 12px 4px 8px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(20,21,24,.78);color:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.tt-power.on{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-on-accent)}
.tt-power:disabled{opacity:.5}
.tt-mark{cursor:pointer;outline:none}
.tt-offscreen{position:absolute;z-index:1;left:50%;top:50%;transform:translate(-50%,-50%);min-height:44px;padding:8px 18px;border-radius:999px;background:var(--c-accent);color:var(--c-on-accent);border:2px solid #fff;font-weight:700;box-shadow:0 6px 18px rgba(0,0,0,.4)}
.tt-mark:focus-visible circle{stroke-width:5}
.tt-tray .tt-hint{margin:0;text-shadow:0 1px 2px #000}
.tt-tray-row{display:flex;align-items:center;gap:10px}
.tt-hand-strip{display:flex;gap:10px;overflow-x:auto;padding:4px 2px;align-self:flex-start;max-width:100%}
.tt-held{flex:none;padding:0;border:0;background:none;border-radius:8px;outline:3px solid transparent;outline-offset:3px;cursor:pointer}
button.tt-held:not(.on){opacity:.82}
.tt-held.on{outline-color:var(--c-accent);opacity:1}
.tt-hud.big{width:clamp(320px,26vw,560px);top:clamp(12px,1.4vw,28px);left:clamp(12px,1.4vw,28px)}
.tt-hud.big .tt-hud-card{padding:clamp(10px,1vw,18px) clamp(12px,1.2vw,22px);font-size:clamp(17px,1.5vw,30px)}
.tt-hud.big .small{font-size:clamp(13px,1.05vw,21px)}
.tt-big-tile{position:absolute;right:clamp(12px,1.4vw,28px);bottom:clamp(12px,1.4vw,28px);padding:clamp(8px,.8vw,14px);border-radius:var(--r-lg);background:rgba(20,21,24,.84);color:#fff;border:1px solid rgba(255,255,255,.22)}

${drawCss}
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important}
}
`;
