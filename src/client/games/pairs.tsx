import { useEffect, useState } from "react";
import { parsePairsState, type CellView, type PairsView } from "../../shared/games/pairs";
import type { GameScreenProps } from "./types";

const LINGER_MS = 2_000;
const CELEBRATION_EMOJI = ["🎉", "🎊", "✨", "⭐", "🎈", "🥳", "🏆", "💥", "🌈", "👑"];

export function PairsScreen({
  view,
  sendMove,
  playerId,
  hostId,
  hostHere,
  interactive = true,
  onAgain,
  onLobby,
}: GameScreenProps) {
  const state = parsePairsState(view);
  const [celebrateOpen, setCelebrateOpen] = useState(true);
  const [pending, setPending] = useState<number[]>([]);
  const displayCells = useLingeringCells(state);

  useEffect(() => {
    if (state?.phase === "done") setCelebrateOpen(true);
  }, [state?.phase]);

  useEffect(() => {
    if (!state || state.phase !== "turn" || state.turnPlayerId !== playerId) {
      setPending([]);
      return;
    }
    setPending((current) =>
      current.filter((index) => {
        const cell = state.cells[index];
        if (!cell || cell.kind !== "down") return false;
        return !state.revealed.includes(index);
      }),
    );
  }, [state, playerId]);

  if (!state) {
    return (
      <section className="card">
        <p className="quiet">This round could not be read.</p>
      </section>
    );
  }

  const finished = state.phase === "done";
  const seated = state.scores.some((score) => score.playerId === playerId);
  const myTurn = state.phase === "turn" && state.turnPlayerId === playerId;
  const canFlip = interactive && seated && myTurn && pending.length < 2;
  const locked = !(interactive && seated && myTurn);
  const revealedCount = state.revealed.length + pending.length;

  return (
    <section className={`card pairs-card${canFlip ? " playing" : " waiting"}`}>
      <TurnBanner state={state} playerId={playerId} seated={seated} revealedCount={revealedCount} />
      <div className={`pairs-grid${locked ? " locked" : ""}`}>
        {displayCells.map((cell, index) => {
          const selected = pending.includes(index);
          const label =
            cell.kind === "down"
              ? selected
                ? "Selected card"
                : "Hidden card"
              : cell.kind === "matched"
                ? `Matched ${cell.emoji}`
                : cell.emoji;
          const face = cell.kind === "up" || cell.kind === "matched" ? cell.emoji : "•";

          if (canFlip && cell.kind === "down" && !selected) {
            return (
              <button
                key={index}
                type="button"
                className="pairs-cell down"
                aria-label={`Flip cell ${index + 1}`}
                onClick={() => {
                  setPending((current) => (current.includes(index) ? current : [...current, index]));
                  sendMove({ type: "flip", index });
                }}
              >
                •
              </button>
            );
          }

          return (
            <div
              key={index}
              className={`pairs-cell ${cell.kind}${selected ? " selected" : ""}`}
              aria-label={label}
            >
              {face}
            </div>
          );
        })}
      </div>

      <h2>Pairs</h2>
      <Scoreboard state={state} playerId={playerId} hostId={hostId} finished={finished} />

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

/**
 * During miss/match the server already holds both cards face up. This only covers a
 * late screen that skipped that update. When the next turn starts, linger clears so
 * nobody can flip while old cards are still fading out.
 */
function useLingeringCells(state: PairsView | null): CellView[] {
  const cells = state?.cells ?? [];
  const phase = state?.phase ?? "turn";
  const resolving = phase === "miss" || phase === "match";
  const signature = state
    ? `${state.phase}:${state.revealed.join(",")}:${state.cells
        .map((cell) => (cell.kind === "down" ? "-" : `${cell.kind}:${cell.emoji}`))
        .join("|")}`
    : "";
  const [linger, setLinger] = useState<Record<number, { emoji: string; until: number }>>({});
  const [, setPulse] = useState(0);

  useEffect(() => {
    if (!state || !resolving) {
      setLinger({});
      return;
    }
    const now = Date.now();
    const snapshot = state.cells;
    setLinger((prev) => {
      const next = { ...prev };
      for (let index = 0; index < snapshot.length; index += 1) {
        const cell = snapshot[index]!;
        if (cell.kind === "up" || cell.kind === "matched") {
          next[index] = { emoji: cell.emoji, until: Math.max(next[index]?.until ?? 0, now + LINGER_MS) };
        }
      }
      return next;
    });
  }, [signature, resolving, state]);

  useEffect(() => {
    if (!resolving) return;
    const times = Object.values(linger).map((item) => item.until);
    if (times.length === 0) return;
    const delay = Math.max(0, Math.min(...times) - Date.now());
    const id = window.setTimeout(() => setPulse((value) => value + 1), delay + 16);
    return () => window.clearTimeout(id);
  }, [linger, resolving]);

  if (!state || !resolving) return cells;

  const now = Date.now();
  return cells.map((cell, index) => {
    if (cell.kind !== "down") return cell;
    const held = linger[index];
    if (held && held.until > now) return { kind: "up", emoji: held.emoji };
    return cell;
  });
}

function TurnBanner({
  state,
  playerId,
  seated,
  revealedCount,
}: {
  state: PairsView;
  playerId: string;
  seated: boolean;
  revealedCount: number;
}) {
  const seconds = useCountdown(state.remainingMs, state.phase);
  const turnName = state.scores.find((score) => score.playerId === state.turnPlayerId)?.name ?? "Someone";
  const progress = `${state.matchedPairs} of ${state.totalPairs} pairs`;

  if (state.phase === "peek") {
    return (
      <div className="turn-banner wait" aria-live="polite">
        <strong>Memorize the board</strong>
        <p>
          {seconds}s · {progress}
        </p>
      </div>
    );
  }

  if (state.phase === "done") {
    return (
      <div className="turn-banner wait" aria-live="polite">
        <strong>That's the round</strong>
        <p>{state.scores.length > 1 ? "Most pairs wins." : progress}</p>
      </div>
    );
  }

  if (state.phase === "miss") {
    return (
      <div className="turn-banner wait" aria-live="polite">
        <strong>Not a pair</strong>
        <p>
          Board locked · {nextPlayerName(state)} goes next · {progress}
        </p>
      </div>
    );
  }

  if (state.phase === "match") {
    return (
      <div className="turn-banner mine" aria-live="polite">
        <strong>Pair!</strong>
        <p>
          Board locked · {nextPlayerName(state)} goes next · {progress}
        </p>
      </div>
    );
  }

  if (seated && state.turnPlayerId === playerId) {
    const flipsLeft = Math.max(0, 2 - revealedCount);
    return (
      <div className="turn-banner mine" aria-live="polite">
        <strong>Your turn</strong>
        <p>{flipsLeft === 1 ? "Flip one more card" : "Flip two cards"}</p>
      </div>
    );
  }

  return (
    <div className="turn-banner wait" aria-live="polite">
      <strong>Waiting for {turnName}</strong>
      <p>{seated ? "You can't flip yet" : "Watching this round"}</p>
    </div>
  );
}

function useCountdown(remainingMs: number, phase: PairsView["phase"]): number {
  const [left, setLeft] = useState(remainingMs);

  useEffect(() => {
    if (phase !== "peek" && phase !== "miss" && phase !== "match") {
      setLeft(0);
      return;
    }
    const started = performance.now();
    setLeft(remainingMs);
    const id = window.setInterval(() => {
      setLeft(Math.max(0, remainingMs - (performance.now() - started)));
    }, 100);
    return () => window.clearInterval(id);
  }, [remainingMs, phase]);

  return Math.ceil(left / 1000);
}

function nextPlayerName(state: PairsView): string {
  if (state.scores.length === 0) return "Someone";
  const index = state.scores.findIndex((score) => score.playerId === state.turnPlayerId);
  const next = index < 0 ? 0 : (index + 1) % state.scores.length;
  return state.scores[next]?.name ?? "Someone";
}

function winnerLine(state: PairsView): string {
  if (state.scores.length === 0) return "Round over";
  const best = state.scores.reduce((highest, score) => Math.max(highest, score.score), 0);
  const leaders = state.scores.filter((score) => score.score === best);
  if (leaders.length === 1) return `${leaders[0]!.name} wins!`;
  if (leaders.length === state.scores.length) return "It's a tie!";
  return `${leaders.map((score) => score.name).join(" & ")} tied!`;
}

function rankedScores(state: PairsView) {
  const ordered = [...state.scores].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  let lastScore: number | null = null;
  let lastPlace = 0;
  return ordered.map((score, index) => {
    const place = score.score === lastScore ? lastPlace : index + 1;
    lastScore = score.score;
    lastPlace = place;
    return { ...score, place };
  });
}

function Celebration({
  state,
  playerId,
  canPlayAgain,
  onAgain,
  onClose,
}: {
  state: PairsView;
  playerId: string;
  canPlayAgain: boolean;
  onAgain?: () => void;
  onClose: () => void;
}) {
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

  const ranking = rankedScores(state);

  return (
    <div className="celebrate" role="dialog" aria-label="Round over">
      <div className="celebrate-panel">
        <p className="celebrate-eyebrow">Round over</p>
        <p className="celebrate-title">{winnerLine(state)}</p>
        {ranking.length > 0 ? (
          <ol className="celebrate-rank">
            {ranking.map((score) => (
              <li key={score.playerId}>
                <span className="place">{score.place}</span>
                <span className="who">
                  {score.name}
                  {score.playerId === playerId ? <span className="you"> You</span> : null}
                </span>
                <span className="tally">
                  {score.score} {score.score === 1 ? "pair" : "pairs"}
                </span>
              </li>
            ))}
          </ol>
        ) : null}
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

function Scoreboard({
  state,
  playerId,
  hostId,
  finished,
}: {
  state: PairsView;
  playerId: string;
  hostId: string;
  finished: boolean;
}) {
  const best = state.scores.reduce((highest, score) => Math.max(highest, score.score), 0);
  const leaders = state.scores.filter((score) => score.score === best).length;

  return (
    <ul className="players" aria-live="polite">
      {state.scores.map((score) => {
        const place =
          finished && state.scores.length > 1 && score.score === best
            ? leaders === 1
              ? "Winner"
              : "Tied"
            : null;
        const turning = state.phase === "turn" && state.turnPlayerId === score.playerId;
        return (
          <li key={score.playerId} className={turning ? "turning" : undefined}>
            <span className="who">{score.name}</span>
            <span className="marks">
              {score.playerId === hostId ? <span className="you">Host</span> : null}
              {score.playerId === playerId ? <span className="you">You</span> : null}
              {turning ? <span className="you">Turn</span> : null}
              {place ? <span className="you">{place}</span> : null}
              <span className="tally">{score.score}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
