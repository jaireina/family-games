import { useEffect, useRef, useState } from "react";
import {
  MAX_ANSWER,
  parseMultiplicationState,
  type MultiplicationState,
  type Score,
} from "../../shared/games/multiplication";
import { ResultOverlay, SessionWinsBoard, StartCountdown } from "./overlays";
import type { GameScreenProps } from "./types";

const ANSWER_DIGITS = String(MAX_ANSWER).length;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export function MultiplicationScreen({
  view,
  sendMove,
  playerId,
  hostId,
  hostHere,
  interactive = true,
  sessionWins = [],
  onAgain,
  onLobby,
}: GameScreenProps) {
  const state = parseMultiplicationState(view);
  const [celebrateOpen, setCelebrateOpen] = useState(true);

  useEffect(() => {
    if (state?.phase === "done") setCelebrateOpen(true);
  }, [state?.phase]);

  if (!state) {
    return (
      <section className="card">
        <p className="quiet">This round could not be read.</p>
      </section>
    );
  }

  const finished = state.phase === "done" || state.index >= state.problems.length;
  const countingDown = state.phase === "countdown";
  const problem = state.problems[state.index];
  if (!finished && !countingDown && !problem) {
    return (
      <section className="card">
        <p className="quiet">This round could not be read.</p>
      </section>
    );
  }

  const seated = state.scores.some((score) => score.playerId === playerId);
  const mine = state.answers.find((answer) => answer.playerId === playerId) ?? null;
  const answered = state.answers.length;
  const ranked = rankScores(state.scores);

  return (
    <section className="card game-card">
      {countingDown ? <StartCountdown remainingMs={state.remainingMs} caption="Multiplication" /> : null}
      {countingDown ? (
        <div aria-live="polite">
          <p className="quiet">Get ready…</p>
        </div>
      ) : finished || !problem ? (
        <div aria-live="polite">
          <p className="quiet">That's the round.</p>
          {state.scores.length > 1 ? <p className="quiet">Lowest time wins.</p> : null}
        </div>
      ) : (
        <div>
          <p className="progress">
            Problem {state.index + 1} of {state.problems.length}
          </p>
          <TurnClock remainingMs={state.remainingMs} turnStartedAt={state.turnStartedAt} />
          <p className="problem" aria-live="polite" aria-label={`${problem.a} times ${problem.b}`}>
            {problem.a} × {problem.b}
          </p>
          {mine ? (
            <p className={mine.correct ? "result good" : "result bad"}>
              {mine.correct ? `${mine.value} is right` : `${mine.value} is not right`} · {mine.seconds}s
            </p>
          ) : null}
        </div>
      )}

      {interactive && !finished && !countingDown && seated && !mine ? (
        <Keypad key={state.index} onSubmit={(value) => sendMove({ type: "answer", value, index: state.index })} />
      ) : null}
      {!seated && !finished ? <p className="quiet">You joined after this round started. You can watch.</p> : null}

      <h2>Time</h2>
      <Scoreboard state={state} playerId={playerId} hostId={hostId} finished={finished} />
      {!finished && !countingDown ? (
        <p className="quiet">
          {answered} of {state.scores.length} answered
        </p>
      ) : null}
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

      <SessionWinsBoard wins={sessionWins} playerId={playerId} />

      {finished && celebrateOpen ? (
        <ResultOverlay
          eyebrow="Round over"
          title={winnerLine(ranked)}
          rows={ranked.map((score) => ({
            id: score.playerId,
            name: score.name,
            detail: `${score.seconds}s · ${score.score} right`,
            you: score.playerId === playerId,
          }))}
          actions={
            playerId === hostId && onAgain ? (
              <button type="button" onClick={onAgain}>
                Play again
              </button>
            ) : null
          }
          onClose={() => setCelebrateOpen(false)}
        />
      ) : null}
    </section>
  );
}

function rankScores(scores: Score[]): Score[] {
  return [...scores].sort((a, b) => a.seconds - b.seconds || b.score - a.score);
}

function winnerLine(ranked: Score[]): string {
  if (ranked.length === 0) return "Round over";
  const best = ranked[0]!.seconds;
  const leaders = ranked.filter((score) => score.seconds === best);
  if (leaders.length === 1) return `${leaders[0]!.name} wins!`;
  return "It's a tie!";
}

function useCountdown(remainingMs: number, turnStartedAt: number | null): number {
  const [left, setLeft] = useState(remainingMs);

  useEffect(() => {
    const started = performance.now();
    setLeft(remainingMs);
    const id = window.setInterval(() => {
      setLeft(Math.max(0, remainingMs - (performance.now() - started)));
    }, 100);
    return () => window.clearInterval(id);
  }, [remainingMs, turnStartedAt]);

  return Math.ceil(left / 1000);
}

function TurnClock({ remainingMs, turnStartedAt }: { remainingMs: number; turnStartedAt: number | null }) {
  const seconds = useCountdown(remainingMs, turnStartedAt);
  return (
    <p className="clock" data-low={seconds <= 3 ? "true" : undefined} aria-live="polite">
      {seconds}s
    </p>
  );
}

function Keypad({ onSubmit }: { onSubmit: (value: number) => void }) {
  const [draft, setDraft] = useState("");
  const draftRef = useRef(draft);
  const onSubmitRef = useRef(onSubmit);
  draftRef.current = draft;
  onSubmitRef.current = onSubmit;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      const onKeypad = target instanceof HTMLElement && Boolean(target.closest(".keypad"));
      if (event.key >= "0" && event.key <= "9") {
        event.preventDefault();
        setDraft((current) => (current + event.key).slice(0, ANSWER_DIGITS));
        return;
      }
      if (event.key === "Backspace") {
        event.preventDefault();
        setDraft((current) => current.slice(0, -1));
        return;
      }
      if (event.key === "Enter" && !onKeypad && draftRef.current) {
        event.preventDefault();
        onSubmitRef.current(Number(draftRef.current));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function submit(value: string) {
    if (!value) return;
    onSubmit(Number(value));
  }

  return (
    <div className="keypad">
      <div className="entry" aria-live="polite" aria-label={draft ? `Answer ${draft}` : "Answer"}>
        {draft ? draft : <span className="quiet">—</span>}
      </div>
      {KEYS.map((digit) => (
        <button key={digit} type="button" className="key" onClick={() => setDraft((current) => (current + digit).slice(0, ANSWER_DIGITS))}>
          {digit}
        </button>
      ))}
      <button type="button" className="key" onClick={() => setDraft((current) => current.slice(0, -1))}>
        Del
      </button>
      <button type="button" className="key" onClick={() => setDraft((current) => (current + "0").slice(0, ANSWER_DIGITS))}>
        0
      </button>
      <button type="button" className="key submit" disabled={!draft} onClick={() => submit(draft)}>
        OK
      </button>
    </div>
  );
}

function Scoreboard({
  state,
  playerId,
  hostId,
  finished,
}: {
  state: MultiplicationState;
  playerId: string;
  hostId: string;
  finished: boolean;
}) {
  const best = state.scores.reduce((lowest, score) => Math.min(lowest, score.seconds), Number.POSITIVE_INFINITY);
  const leaders = state.scores.filter((score) => score.seconds === best).length;

  return (
    <ul className="players" aria-live="polite">
      {state.scores.map((score) => {
        const answer = state.answers.find((item) => item.playerId === score.playerId) ?? null;
        const place =
          finished && state.scores.length > 1 && score.seconds === best ? (leaders === 1 ? "Winner" : "Tied") : null;
        return (
          <li key={score.playerId}>
            <span className="who">
              {score.name}
              {finished ? <span className="given"> {score.score} right</span> : null}
              {!finished && answer ? <span className="given"> {answer.value}</span> : null}
            </span>
            <span className="marks">
              {score.playerId === hostId ? <span className="you">Host</span> : null}
              {score.playerId === playerId ? <span className="you">You</span> : null}
              {place ? <span className="you">{place}</span> : null}
              {!finished && answer ? (
                <span className={answer.correct ? "right" : "miss"}>{answer.correct ? "Right" : "Miss"}</span>
              ) : null}
              {!finished && !answer ? <span className="wait">Waiting</span> : null}
              <span className="tally">{score.seconds}s</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
