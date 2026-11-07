import type { CSSProperties } from "react";
import { joinUrl, readableBase } from "../join-url.js";
import { hostOf, isScreenHost, playersNeeded, playersOver, presentPlayers } from "../room-state.js";
import { S } from "../strings.js";
import { tileGrid } from "../tile-grid.js";
import { useJoinBase, type JoinBase } from "../use-join-base.js";
import { useRoom, type UseRoom } from "../use-room.js";
import { useWakeLock } from "../use-wake-lock.js";
import { AddressFix } from "./AddressFix.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { Avatar } from "./Avatar.js";
import { ReconnectBanner, Toast } from "./Feedback.js";
import { Icon } from "./Icon.js";
import { QrCode } from "./QrCode.js";
import { BigFavourite, BigResults, BigRound, BigStory } from "./RevealScreens.js";
import { FatalScreen, Splash } from "./Screens.js";
import { GameVote, startNote } from "./GameVote.js";
import { BigImposterResult, BigImposterResults, BigImposterRound, BigImposterWords } from "./ImposterScreens.js";
import { BigMapBet, BigMapGuess, BigMapResults, BigMapReveal, BigMapTeamVote } from "./MapScreens.js";
import { BigCodes, BigCodesTeams } from "./CodesScreens.js";
import { BigShadeResults, BigShadeReveal, BigShadeRound } from "./ShadeScreens.js";
import { BigHarvest } from "./HarvestScreens.js";
import { BigTowns, BigTownsResults } from "./TownsScreens.js";
import { BigDialResults, BigDialReveal, BigDialRound } from "./DialScreens.js";
import { BigTimelineBet, BigTimelineGuess, BigTimelineResults, BigTimelineReveal } from "./TimelineScreens.js";
import { BigMind, BigMindLevel, BigMindResults } from "./MindScreens.js";
import { BigPatchDraw, BigPatchPrompts, BigPatchResults, BigPatchSheet } from "./PatchScreens.js";
import { BigProbe, BigProbeResults, BigProbeWords } from "./ProbeScreens.js";
import { BigBluffResults, BigBluffReveal, BigBluffVote, BigBluffWrite } from "./BluffScreens.js";
import { BigTiles, BigTilesResults } from "./TilesScreens.js";
import { SoundControl, TimerSounds, useRoomSounds } from "./SoundControl.js";
import { BigThingsGuess, BigThingsResults, BigThingsReveal, BigThingsWrite } from "./ThingsScreens.js";
import { BotControls } from "./GameOptions.js";
import { BigSetup } from "./SetupScreen.js";

/** Column and row counts for the roster grid, handed to the stylesheet as CSS variables. */
const gridStyle = (count: number): CSSProperties => {
  const { cols, rows } = tileGrid(count);
  return { "--cols": cols, "--rows": rows } as CSSProperties;
};

/**
 * The big-screen view of a room: never a player, but the host whenever it is connected (the first big
 * screen to join hosts). In the lobby it shows the room code, the QR code and everyone who has joined,
 * live, with the host's controls: bots, removing players, and closing the vote. Then it shows the chosen
 * game's options, which it sets when it hosts, and starts the game. It paces the reveal
 * (Next, or Space / → on its keyboard) and starts the next game. If it drops for good, hosting passes to
 * another screen or a player and the game carries on.
 */
export function BigScreen({ code }: { code: string }) {
  const room = useRoom({ code, role: "display" });
  const { view, serverNow } = room;
  const joinBase = useJoinBase();
  useWakeLock(true);
  useRoomSounds(view, serverNow);

  if (view.fatal) return <FatalScreen fatal={view.fatal} big />;
  if (!view.welcomed) return <Splash big text={S.screen.connecting} showExit />;

  const inGame = view.phase !== "lobby" && view.phase !== "setup";
  return (
    <TimerSounds.Provider value={BIG_TICKS}>
      <ReconnectBanner status={view.status} welcomed={view.welcomed} />
      <SoundControl onEndGame={inGame && isScreenHost(view) ? room.endGame : null} />
      {view.phase === "lobby" ? (
        <ScreenLobby code={code} room={room} joinBase={joinBase} />
      ) : view.phase === "setup" ? (
        <main className="screen">
          <JoinPanel code={code} joinBase={joinBase} />
          <BigSetup room={room} />
        </main>
      ) : (
        <>
          <ScreenInGame room={room} />
          <JoinCorner code={code} joinBase={joinBase} />
        </>
      )}
      <Toast notice={view.notice} onDismiss={room.dismissNotice} />
    </TimerSounds.Provider>
  );
}

/** The big screen's countdowns tick, following its mute switch. */
const BIG_TICKS = { on: true, always: false };

function ScreenLobby({ code, room, joinBase }: { code: string; room: UseRoom; joinBase: JoinBase }) {
  const { view } = room;
  const present = presentPlayers(view);
  const host = hostOf(view);
  const need = playersNeeded(view);
  const hosting = isScreenHost(view);

  const status = hosting
    ? need > 0
      ? S.screen.youHostNeedMore(host?.name ?? null, need)
      : S.screen.youHost(host?.name ?? null)
    : !host
      ? S.screen.waitingForHostUnknown
      : need > 0
        ? S.screen.needMore(need)
        : S.screen.waitingForHost(host.name);

  return (
    <main className="screen">
      <JoinPanel code={code} joinBase={joinBase} />

      <section className="screen-roster" aria-labelledby="screen-players">
        <header className="screen-roster-head">
          <h2 id="screen-players" className="screen-heading">
            {S.screen.players}
          </h2>
          <span className="count" aria-live="polite">
            {S.screen.countOf(present.length)}
          </span>
        </header>

        {present.length === 0 ? (
          <p className="screen-empty">{S.screen.emptyRoster}</p>
        ) : (
          <ul className={`tiles cols-${tileGrid(present.length).cols}`} style={gridStyle(present.length)}>
            {present.map((p) => (
              <li key={p.id} className={`tile${p.connected ? "" : " offline"}`}>
                <Avatar player={p} size={56} />
                <span className="tile-name" title={p.name}>
                  {p.name}
                </span>
                {p.id === view.hostId ? (
                  <span className="tile-badge">
                    <Icon name="crown" size={16} />
                    {S.lobby.host}
                  </span>
                ) : null}
                {!p.connected ? <span className="tile-off">{S.lobby.offline}</span> : null}
                {p.bot ? <span className="tile-bot">{S.lobby.bot}</span> : null}
                {hosting && p.id !== view.hostId && !p.bot ? (
                  <ConfirmButton
                    className="tile-make-host"
                    label={<Icon name="crown" size={16} />}
                    armedLabel={S.lobby.makeHostConfirm}
                    ariaLabel={S.lobby.makeHostLabel(p.name)}
                    armedAriaLabel={S.lobby.makeHostConfirmLabel(p.name)}
                    onConfirm={() => room.makeHost(p.id)}
                  />
                ) : null}
                {hosting ? (
                  <ConfirmButton
                    className="tile-kick"
                    label="×"
                    armedLabel={S.lobby.removeConfirm}
                    ariaLabel={S.lobby.removeLabel(p.name)}
                    armedAriaLabel={S.lobby.removeConfirmLabel(p.name)}
                    onConfirm={() => room.kick(p.id)}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}

        <footer className="screen-foot">
          <p className="screen-status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            {status}
          </p>
          <GameVote view={view} onVote={null} big />
          <p className="muted screen-next">{startNote(view)}</p>
          {hosting ? (
            <div className="screen-host-actions">
              <BotControls view={view} onAddBot={room.addBot} onRemoveBots={room.removeBots} />
              <button type="button" className="btn primary screen-start" disabled={need > 0 || playersOver(view) > 0} onClick={room.startGame}>
                {S.screen.start}
              </button>
            </div>
          ) : null}
        </footer>
      </section>
    </main>
  );
}

/** How to join: the address, the room code and the QR code. */
function JoinPanel({ code, joinBase }: { code: string; joinBase: JoinBase }) {
  return (
    <section className="screen-join" aria-label={S.screen.scan}>
      <div className="screen-join-text">
        <div className="lbl big">{S.screen.joinAt}</div>
        <div className="join-url big">{readableBase(joinBase.base)}</div>
        <div className="lbl big">{S.screen.roomCode}</div>
        <div className="big-code" role="img" aria-label={`${S.screen.roomCode} ${code.split("").join(" ")}`}>
          {code.split("").map((ch, i) => (
            <span key={i} className="big-letter" aria-hidden="true">
              {ch}
            </span>
          ))}
        </div>
      </div>
      <QrCode text={joinUrl(joinBase.base, code)} label={`QR code to join room ${code}`} className="qr screen-qr" />
      <AddressFix joinBase={joinBase} />
    </section>
  );
}

/** The big screen once a game is running. It shows the rounds' progress, then plays every story for the room. */
function ScreenInGame({ room }: { room: UseRoom }) {
  const { view, serverNow } = room;
  switch (view.phase) {
    case "prompts":
    case "draw":
    case "guess":
      return <BigRound view={view} serverNow={serverNow} />;
    case "reveal":
    case "unmask":
      return view.story ? <BigStory key={view.story.index} view={view} serverNow={serverNow} onAdvance={room.advanceReveal} /> : <Splash big text={S.game.counting} />;
    case "favourite":
      return <BigFavourite view={view} serverNow={serverNow} />;
    case "tiles":
      return <BigTiles view={view} serverNow={serverNow} />;
    case "imposterWords":
      return <BigImposterWords view={view} onBegin={isScreenHost(view) ? room.imposterBegin : null} />;
    case "imposterRound":
      return <BigImposterRound view={view} serverNow={serverNow} />;
    case "imposterResult":
      return <BigImposterResult view={view} onNext={isScreenHost(view) ? room.imposterNext : null} serverNow={serverNow} />;
    case "bluffWrite":
      return <BigBluffWrite view={view} serverNow={serverNow} />;
    case "bluffVote":
      return <BigBluffVote view={view} serverNow={serverNow} />;
    case "bluffReveal":
      return <BigBluffReveal view={view} onNext={isScreenHost(view) ? room.bluffNext : null} />;
    case "thingsWrite":
      return <BigThingsWrite view={view} serverNow={serverNow} />;
    case "thingsGuess":
      return <BigThingsGuess view={view} serverNow={serverNow} />;
    case "thingsReveal":
      return <BigThingsReveal view={view} onNext={isScreenHost(view) ? room.thingsNext : null} />;
    case "mapGuess":
      return <BigMapGuess key={`map-${view.map?.round?.round ?? 0}`} view={view} serverNow={serverNow} />;
    case "mapTeamVote":
      return <BigMapTeamVote view={view} serverNow={serverNow} />;
    case "mapBet":
      return <BigMapBet view={view} serverNow={serverNow} />;
    case "mapReveal":
      return <BigMapReveal key={`map-reveal-${view.map?.reveal?.round ?? 0}`} view={view} onNext={isScreenHost(view) ? room.mapNext : null} />;
    case "codesTeams":
      return <BigCodesTeams view={view} onShuffle={isScreenHost(view) ? room.codesShuffle : null} onBegin={isScreenHost(view) ? room.codesBegin : null} />;
    case "codes":
      return <BigCodes view={view} serverNow={serverNow} onPlayAgain={null} />;
    case "shadeClue":
    case "shadePick":
      return <BigShadeRound view={view} serverNow={serverNow} />;
    case "shadeReveal":
      return <BigShadeReveal view={view} onNext={isScreenHost(view) ? room.shadeNext : null} />;
    case "harvest":
      return <BigHarvest view={view} onPlayAgain={null} />;
    case "townsTurn":
      return <BigTowns view={view} />;
    case "dialClue":
    case "dialGuess":
      return <BigDialRound view={view} serverNow={serverNow} />;
    case "dialReveal":
      return <BigDialReveal view={view} onNext={isScreenHost(view) ? room.dialNext : null} />;
    case "timelineGuess":
      return <BigTimelineGuess view={view} serverNow={serverNow} />;
    case "timelineBet":
      return <BigTimelineBet view={view} serverNow={serverNow} />;
    case "timelineReveal":
      return <BigTimelineReveal view={view} onNext={isScreenHost(view) ? room.timelineNext : null} />;
    case "mind":
      return <BigMind view={view} serverNow={serverNow} />;
    case "mindLevel":
      return <BigMindLevel view={view} onNext={isScreenHost(view) ? room.mindNext : null} />;
    case "patchPrompts":
      return <BigPatchPrompts view={view} serverNow={serverNow} />;
    case "patchDraw":
      return <BigPatchDraw view={view} serverNow={serverNow} />;
    case "patchReveal":
    case "patchVote":
    case "patchScore":
      return <BigPatchSheet key={`sheet-${view.patch?.sheet?.game ?? 0}-${view.patch?.sheet?.index ?? 0}`} view={view} serverNow={serverNow} onNext={isScreenHost(view) ? room.patchNext : null} />;
    case "probeWords":
      return <BigProbeWords view={view} serverNow={serverNow} />;
    case "probe":
      return <BigProbe view={view} serverNow={serverNow} />;
    case "results":
      if (view.game === "shade") return <BigShadeResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "harvest") return <BigHarvest view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "towns") return <BigTownsResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "dial") return <BigDialResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "timeline") return <BigTimelineResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "bluff") return <BigBluffResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "codes") return <BigCodes view={view} serverNow={serverNow} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "mind") return <BigMindResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "map") return <BigMapResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "patch") return <BigPatchResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "things") return <BigThingsResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "probe") return <BigProbeResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      if (view.game === "imposter") return <BigImposterResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />;
      return view.game === "tiles" ? (
        <BigTilesResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />
      ) : (
        <BigResults view={view} onPlayAgain={isScreenHost(view) ? room.playAgain : null} />
      );
    default:
      return null;
  }
}

/** During a game: a small QR code and the room code in a corner, so anyone can join late or come back. */
function JoinCorner({ code, joinBase }: { code: string; joinBase: JoinBase }) {
  return (
    <aside className="join-corner" aria-label={S.screen.rejoin}>
      <QrCode text={joinUrl(joinBase.base, code)} label={`QR code to join room ${code}`} className="qr join-corner-qr" />
      <div className="join-corner-text">
        <span className="lbl">{S.screen.rejoin}</span>
        <span className="join-corner-code">{code}</span>
      </div>
    </aside>
  );
}
