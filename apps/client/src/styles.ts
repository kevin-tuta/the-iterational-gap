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
.settings-sheet{gap:18px}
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
.sound-menu{position:absolute;top:calc(100% + 8px);right:0;display:flex;flex-direction:column;min-width:180px;padding:6px;border-radius:var(--r-md);background:var(--c-raised);border:1px solid var(--c-control);box-shadow:0 10px 30px rgba(0,0,0,.5)}
.sound-menu button{height:44px;padding:0 14px;border:0;border-radius:9px;background:transparent;text-align:left;font-size:16px;font-weight:600;color:var(--c-text-muted)}
.sound-menu button[aria-checked=true]{background:var(--c-accent-soft);color:var(--c-accent)}
@keyframes pulse{50%{opacity:.55}}
/* Keep clear of the corner controls: music and full screen (top right), the join QR (bottom left, in game). */
.big-head{padding-right:clamp(150px,13vw,260px)}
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

${drawCss}
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important}
}
`;
