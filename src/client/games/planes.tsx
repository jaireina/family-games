import { useEffect, useRef, useState } from "react";
import Phaser from "phaser";
import { FINISH_X, parsePlanesState, type Plane, type PlanesState } from "../../shared/games/planes";
import type { GameScreenProps } from "./types";
import { PlanesScene } from "./planes-scene";

const CELEBRATION_EMOJI = ["🎉", "🎊", "✨", "⭐", "🎈", "🥳", "🏆", "💥", "🌈", "👑"];

export function PlanesScreen({
  view,
  sendMove,
  playerId,
  hostId,
  hostHere,
  interactive = true,
  onAgain,
  onLobby,
}: GameScreenProps) {
  const state = parsePlanesState(view);
  const stageRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PlanesScene | null>(null);
  const flapRef = useRef<() => void>(() => {});
  const syncRef = useRef<() => void>(() => {});
  const [localFlaps, setLocalFlaps] = useState(0);
  const [celebrateOpen, setCelebrateOpen] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const serverNow = useServerNow(state?.simTime ?? Date.now());

  const mine = state?.planes.find((plane) => plane.playerId === playerId) ?? null;
  const seated = Boolean(mine);
  const serverFlaps = mine?.flaps ?? 0;
  const suppressed = !mine || state?.phase !== "flying" || mine.status === "frozen" || mine.status === "away" || mine.status === "finished";
  const pending = !suppressed && localFlaps > serverFlaps;
  const canFlap = interactive && seated && !suppressed && (mine?.status === "flying" || mine?.status === "invincible");

  flapRef.current = () => {
    if (!canFlap) return;
    setLocalFlaps((current) => current + 1);
    sendMove({ type: "flap" });
  };

  syncRef.current = () => {
    if (!state) return;
    sceneRef.current?.sync(state, playerId, canFlap, pending);
  };

  useEffect(() => {
    if (state?.phase === "done") setCelebrateOpen(true);
  }, [state?.phase]);

  useEffect(() => {
    setLocalFlaps((current) => (suppressed || serverFlaps >= current ? serverFlaps : current));
  }, [suppressed, serverFlaps]);

  useEffect(() => {
    const parent = stageRef.current;
    if (!parent) return;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor: "#9fd4ee",
      banner: false,
      audio: { noAudio: true },
      render: { smoothPixelArt: true },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 480,
        height: 270,
        expandParent: false,
      },
      scene: PlanesScene,
      callbacks: {
        postBoot: (booted) => {
          const scene = booted.scene.getScene("planes") as PlanesScene;
          sceneRef.current = scene;
          scene.setFlap(() => flapRef.current());
          syncRef.current();
        },
      },
    });
    return () => {
      sceneRef.current = null;
      game.destroy(true);
    };
  }, []);

  useEffect(() => {
    syncRef.current();
  }, [state, playerId, canFlap, pending]);

  useEffect(() => {
    const onChange = () => {
      setFullscreen(Boolean(document.fullscreenElement));
      window.setTimeout(() => sceneRef.current?.refreshScale(), 50);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggleFullscreen() {
    const wrap = wrapRef.current;
    if (!wrap) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await wrap.requestFullscreen();
    } catch {
      // Some browsers block fullscreen without a recent gesture, or don't support it.
    }
  }

  if (!state) {
    return (
      <section className="card">
        <p className="quiet">This round could not be read.</p>
      </section>
    );
  }

  const finished = state.phase === "done";
  const ranked = rankPlanes(state);

  const countdownLeft = Math.max(0, state.countdownUntil - serverNow);
  const countdownSeconds = Math.ceil(countdownLeft / 1000);
  const countdownLabel = state.phase === "countdown" ? (countdownSeconds > 0 ? String(countdownSeconds) : "Go!") : null;

  return (
    <section className="card pairs-card planes-card">
      <Banner state={state} mine={mine} seated={seated} serverNow={serverNow} />
      <div ref={wrapRef} className="planes-stage-wrap">
        <div ref={stageRef} className="planes-stage" />
        <button
          type="button"
          className="planes-fullscreen"
          onClick={toggleFullscreen}
          aria-pressed={fullscreen}
        >
          {fullscreen ? "Exit full screen" : "Full screen"}
        </button>
        {countdownLabel ? (
          <div className="planes-countdown" aria-live="assertive">
            <strong>{countdownLabel}</strong>
            <p>{countdownSeconds > 0 ? "Get ready" : "Fly!"}</p>
          </div>
        ) : null}
      </div>
      <h2>Race</h2>
      <ul className="players" aria-live="polite">
        {ranked.map((plane) => (
          <li key={plane.playerId} className={plane.playerId === playerId ? "turning" : undefined}>
            <span className="who">
              <span className="swatch" style={{ background: plane.color }} />
              {plane.name}
            </span>
            <span className="marks">
              {plane.playerId === hostId ? <span className="you">Host</span> : null}
              {plane.playerId === playerId ? <span className="you">You</span> : null}
              {state.winnerId === plane.playerId ? <span className="you">Winner</span> : null}
              <span className="tally">{progressLabel(plane)}</span>
            </span>
          </li>
        ))}
      </ul>

      {finished && playerId === hostId ? (
        <>
          <button type="button" onClick={onAgain} disabled={!onAgain}>
            Play again
          </button>
          {onLobby ? (
            <button type="button" className="secondary" onClick={onLobby}>
              Back to lobby
            </button>
          ) : null}
        </>
      ) : null}
      {finished && playerId !== hostId ? (
        <p className="quiet">{hostHere ? "Waiting for the host." : "The host has left."}</p>
      ) : null}
      {!seated && !finished ? <p className="quiet">You joined after this round started. You can watch.</p> : null}

      {finished && celebrateOpen ? (
        <Celebration
          state={state}
          playerId={playerId}
          canPlayAgain={playerId === hostId && Boolean(onAgain)}
          onAgain={onAgain}
          onClose={() => setCelebrateOpen(false)}
        />
      ) : null}
    </section>
  );
}

function progressLabel(plane: Plane): string {
  if (plane.status === "finished") return "End";
  if (plane.status === "away") return "Away";
  if (plane.status === "frozen") return "Crashed";
  return `${Math.min(100, Math.round((plane.x / FINISH_X) * 100))}%`;
}

function rankPlanes(state: PlanesState): Plane[] {
  return [...state.planes].sort((a, b) => {
    if (a.playerId === state.winnerId) return -1;
    if (b.playerId === state.winnerId) return 1;
    return b.x - a.x;
  });
}

function Banner({
  state,
  mine,
  seated,
  serverNow,
}: {
  state: PlanesState;
  mine: Plane | null;
  seated: boolean;
  serverNow: number;
}) {
  const leader = rankPlanes(state)[0];

  if (state.phase === "countdown") {
    const seconds = Math.max(0, Math.ceil((state.countdownUntil - serverNow) / 1000));
    return (
      <div className="turn-banner wait" aria-live="polite">
        <strong>Get ready</strong>
        <p>{seconds}s · tap to climb, or you'll sink</p>
      </div>
    );
  }

  if (state.phase === "done") {
    const winner = state.planes.find((plane) => plane.playerId === state.winnerId);
    return (
      <div className="turn-banner mine" aria-live="polite">
        <strong>{winner ? `${winner.name} wins` : "Race over"}</strong>
        <p>First to the line</p>
      </div>
    );
  }

  if (mine?.status === "frozen") {
    const seconds = Math.max(0, Math.ceil(((mine.frozenUntil ?? serverNow) - serverNow) / 1000));
    return (
      <div className="turn-banner wait" aria-live="polite">
        <strong>Crashed</strong>
        <p>Frozen · {seconds}s</p>
      </div>
    );
  }

  if (mine?.status === "invincible") {
    return (
      <div className="turn-banner mine" aria-live="polite">
        <strong>Climb out</strong>
        <p>Hazards won't stop you for a moment</p>
      </div>
    );
  }

  if (mine?.status === "away") {
    return (
      <div className="turn-banner wait" aria-live="polite">
        <strong>Reconnecting</strong>
        <p>Your plane is waiting</p>
      </div>
    );
  }

  if (seated && mine?.status === "flying") {
    const behind = leader && leader.playerId !== mine.playerId && leader.x > mine.x + 48;
    return (
      <div className="turn-banner mine" aria-live="polite">
        <strong>Tap to climb</strong>
        <p>{behind && leader ? `${leader.name} is ahead` : "You're in front"}</p>
      </div>
    );
  }

  return (
    <div className="turn-banner wait" aria-live="polite">
      <strong>Watching</strong>
      <p>{leader ? `${leader.name} is leading` : "The race is on"}</p>
    </div>
  );
}

function useServerNow(simTime: number): number {
  const offset = useRef(simTime - Date.now());
  const [now, setNow] = useState(simTime);

  useEffect(() => {
    offset.current = simTime - Date.now();
    setNow(simTime);
  }, [simTime]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() + offset.current), 100);
    return () => window.clearInterval(id);
  }, []);

  return now;
}

function Celebration({
  state,
  playerId,
  canPlayAgain,
  onAgain,
  onClose,
}: {
  state: PlanesState;
  playerId: string;
  canPlayAgain: boolean;
  onAgain?: () => void;
  onClose: () => void;
}) {
  const ranked = rankPlanes(state);
  const winner = ranked.find((plane) => plane.playerId === state.winnerId) ?? ranked[0];
  const flakes = Array.from({ length: 28 }, (_, slot) => {
    const emoji = CELEBRATION_EMOJI[slot % CELEBRATION_EMOJI.length]!;
    const side = slot % 2 === 0 ? 1 : -1;
    return {
      emoji,
      key: `${emoji}-${slot}`,
      left: 4 + ((slot * 13) % 92),
      delay: (slot % 10) * 0.08,
      drift: ((slot * 11) % 49) - 24,
      burstX: side * (36 + (slot % 6) * 16),
      burstY: -28 - (slot % 7) * 12,
    };
  });

  return (
    <div className="celebrate" role="dialog" aria-label="Race over">
      <div className="celebrate-panel">
        <p className="celebrate-eyebrow">Race over</p>
        <p className="celebrate-title">{winner ? `${winner.name} wins!` : "Race over"}</p>
        <ol className="celebrate-rank">
          {ranked.map((plane, index) => (
            <li key={plane.playerId}>
              <span className="place">{index + 1}</span>
              <span className="who">
                <span className="swatch" style={{ background: plane.color }} />
                {plane.name}
                {plane.playerId === playerId ? <span className="you"> You</span> : null}
              </span>
              <span className="tally">{plane.status === "finished" ? "Finished" : progressLabel(plane)}</span>
            </li>
          ))}
        </ol>
        <div className="celebrate-actions">
          {canPlayAgain ? (
            <button type="button" onClick={onAgain}>
              Play again
            </button>
          ) : null}
          <button type="button" className="secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <div className="celebrate-sky" aria-hidden="true">
        {flakes.map((flake) => (
          <span
            key={flake.key}
            className="celebrate-flake"
            style={{
              left: `${flake.left}%`,
              animationDelay: `${flake.delay}s`,
              ["--drift" as string]: `${flake.drift}px`,
              ["--burst-x" as string]: `${flake.burstX}px`,
              ["--burst-y" as string]: `${flake.burstY}px`,
            }}
          >
            {flake.emoji}
          </span>
        ))}
      </div>
    </div>
  );
}
