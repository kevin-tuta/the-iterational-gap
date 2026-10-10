import { tokensCss } from "@dtg/ui";

/**
 * Styles for every client screen. Colours, radii and spacing are the shared tokens (CSS variables);
 * the big-screen view sizes everything with clamp() so one layout reads from a laptop to a 4K TV.
 */
export const css = `${tokensCss()}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%;background:var(--c-bg);color:var(--c-text);font-family:var(--font);-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%}
body{overscroll-behavior-y:none}
/* focus mode: during a game, ignore the touches that throw players out by accident (see use-leave-guard.ts) */
html.guarded,html.guarded body{overscroll-behavior:none;touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
html.guarded input,html.guarded textarea{-webkit-user-select:text;user-select:text}
:fullscreen,::backdrop{background:var(--c-bg)}
.focus-bar{position:fixed;top:0;left:0;right:0;z-index:25;display:flex;justify-content:center;gap:4px;padding:calc(6px + env(safe-area-inset-top)) 12px 6px;pointer-events:none}
.focus-bar>*{pointer-events:auto}
.focus-bar-go{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--c-control-border);background:var(--c-raised);font-size:14px;font-weight:700;box-shadow:0 6px 20px rgba(0,0,0,.4)}
.focus-bar-x{width:36px;height:36px;border-radius:999px;border:1px solid var(--c-control-border);background:var(--c-raised);font-size:20px;line-height:1;color:var(--c-text-muted)}
.tip{border:1px solid var(--c-line);border-radius:var(--r-md);padding:10px 12px}
.tip summary{cursor:pointer;font-size:14px;font-weight:600}
.tip p{margin-top:8px}
.screen-fs{align-self:center}
h1,h2,p{margin:0}
button,input{font:inherit;color:inherit}
button{cursor:pointer}
button:focus-visible,input:focus-visible{outline:2px solid var(--c-accent);outline-offset:2px}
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
.avatar.pic{overflow:hidden;background:var(--c-paper)}
.avatar.pic>svg,.avatar.pic>canvas{width:100%;height:100%;display:block}

/* avatar choosing */
.avatar-edit{position:relative;padding:0;border:0;background:none;border-radius:50%;flex-shrink:0}
.avatar-edit-badge{position:absolute;right:-3px;bottom:-3px;width:20px;height:20px;border-radius:50%;background:var(--c-accent);color:var(--c-on-accent);display:grid;place-items:center;border:2px solid var(--c-panel)}
.avatar-choose{display:flex;align-items:center;gap:14px;padding:10px;margin:-4px 0 4px;border:1px dashed var(--c-control-border);border-radius:var(--r-md);background:transparent;text-align:left}
.avatar-choose-text{display:flex;flex-direction:column;gap:2px}
.preset-grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,1fr);gap:10px;justify-items:center}
.preset{padding:4px;border-radius:50%;border:3px solid transparent;background:none;line-height:0}
.preset[aria-pressed=true]{border-color:var(--c-accent)}
.preset:hover .avatar{transform:scale(1.05)}
.drawer{display:flex;flex-direction:column;gap:12px}
.avatar-canvas{width:min(100%,340px);aspect-ratio:1;align-self:center;border-radius:var(--r-lg);overflow:hidden;background:var(--c-bg-deep)}
.draw-tools{display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:center}
.tool-btn{width:40px;height:40px;border-radius:var(--r-md);border:1px solid var(--c-control-border);background:transparent;display:grid;place-items:center}
.tool-btn[aria-pressed=true]{background:var(--c-accent-soft);border-color:var(--c-accent);color:var(--c-accent)}
.tool-btn:disabled{opacity:.35}
.tool-btn .dot{border-radius:50%;background:currentColor;display:block}
.tool-gap{width:3px}
.swatches{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.swatch{width:32px;height:32px;border-radius:50%;border:2px solid var(--c-control-border);padding:0}
.swatch[aria-checked=true]{outline:3px solid var(--c-accent);outline-offset:2px}

/* segmented choices (tabs, settings) */
.segmented{display:flex;gap:4px;padding:4px;border-radius:var(--r-md);background:var(--c-bg-deep);border:1px solid var(--c-line)}
.segmented.wrap{flex-wrap:wrap}
.seg{flex:1;min-height:40px;padding:0 10px;border:0;border-radius:9px;background:transparent;color:var(--c-text-muted);font-weight:600;font-size:14px;white-space:nowrap}
.seg[aria-selected=true],.seg[aria-checked=true]{background:var(--c-control);color:var(--c-text)}

/* settings sheet */
.settings-line{display:flex;align-items:flex-start;gap:10px;justify-content:space-between}
.settings-line>.btn{flex-shrink:0}
.field{display:flex;flex-direction:column;gap:8px}
.stepper{display:flex;align-items:center;gap:6px;align-self:flex-start}
.step-btn{width:48px;height:48px;border-radius:var(--r-md);border:1px solid var(--c-control-border);background:transparent;font-size:24px;font-weight:600}
.step-btn:disabled{opacity:.35}
.step-value{min-width:48px;text-align:center;font-size:24px;font-weight:800}
.timer-row{display:flex;flex-direction:column;gap:4px}
.timer-label{font-size:13px;color:var(--c-text-muted)}
.switch-row{display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:pointer}
.switch-row>span{display:flex;flex-direction:column;gap:2px}
.switch-title{font-weight:700}
.switch{appearance:none;-webkit-appearance:none;flex-shrink:0;width:52px;height:30px;border-radius:999px;background:var(--c-control);position:relative;cursor:pointer;margin:0;transition:background .15s}
.switch::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:var(--c-text);transition:transform .15s}
.switch:checked{background:var(--c-accent)}
.switch:checked::after{transform:translateX(22px);background:var(--c-on-accent)}
.switch:focus-visible{outline:2px solid var(--c-accent);outline-offset:2px}
.tags{display:flex;flex-wrap:wrap;gap:6px}
.tag{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 8px;border-radius:999px;background:var(--c-raised);color:var(--c-text-muted);border:1px solid var(--c-control)}
.tag.host{background:var(--c-accent-soft);color:var(--c-accent);border-color:transparent}
.tag.you{color:var(--c-text);border-color:var(--c-control-border)}
@keyframes pop{from{opacity:0;transform:scale(.96) translateY(6px)}to{opacity:1;transform:none}}

/* phone lobby */
.lobby{align-items:stretch;max-width:560px;margin:0 auto;width:100%;gap:20px}
.lobby-head{display:flex;justify-content:space-between;align-items:flex-end;gap:12px}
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
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important}
}
`;
