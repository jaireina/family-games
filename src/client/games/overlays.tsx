import { useEffect, useState, type ReactNode } from "react";
import type { SessionWin } from "../../shared/protocol";

const CELEBRATION_EMOJI = ["🎉", "🎊", "✨", "⭐", "🎈", "🥳", "🏆", "💥", "🌈", "👑"];

export type RankRow = {
  id: string;
  name: string;
  detail: string;
  color?: string;
  you?: boolean;
};

export function StartCountdown({
  seconds,
  remainingMs,
  caption,
}: {
  seconds?: number;
  remainingMs?: number;
  caption?: string;
}) {
  const [leftMs, setLeftMs] = useState(remainingMs ?? (seconds ?? 0) * 1000);

  useEffect(() => {
    if (remainingMs == null) {
      setLeftMs((seconds ?? 0) * 1000);
      return;
    }
    const started = performance.now();
    setLeftMs(remainingMs);
    const id = window.setInterval(() => {
      setLeftMs(Math.max(0, remainingMs - (performance.now() - started)));
    }, 100);
    return () => window.clearInterval(id);
  }, [remainingMs, seconds]);

  const shown = remainingMs == null ? (seconds ?? 0) : Math.ceil(leftMs / 1000);
  return (
    <div className="start-countdown" aria-live="assertive">
      <strong>{shown > 0 ? String(shown) : "Go!"}</strong>
      <p>{shown > 0 ? caption ?? "Get ready" : "Go!"}</p>
    </div>
  );
}

export function ResultOverlay({
  title,
  eyebrow,
  rows,
  actions,
  onClose,
}: {
  title: string;
  eyebrow?: string;
  rows: RankRow[];
  actions?: ReactNode;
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

  return (
    <div className="celebrate" role="dialog" aria-label="Round over">
      <div className="celebrate-panel">
        {eyebrow ? <p className="celebrate-eyebrow">{eyebrow}</p> : null}
        <p className="celebrate-title">{title}</p>
        {rows.length > 0 ? (
          <ol className="celebrate-rank">
            {rows.map((row, index) => (
              <li key={row.id}>
                <span className="place">{index + 1}</span>
                <span className="who">
                  {row.color ? <span className="swatch" style={{ background: row.color }} /> : null}
                  {row.name}
                  {row.you ? <span className="you"> You</span> : null}
                </span>
                <span className="tally">{row.detail}</span>
              </li>
            ))}
          </ol>
        ) : null}
        <div className="celebrate-actions">
          {actions}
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

export function SessionWinsBoard({
  wins,
  playerId,
}: {
  wins: SessionWin[];
  playerId: string;
}) {
  if (wins.length === 0) return null;
  const ranked = [...wins].sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name));
  return (
    <>
      <h2>Session wins</h2>
      <ul className="players" aria-live="polite">
        {ranked.map((row) => (
          <li key={row.playerId} className={row.playerId === playerId ? "turning" : undefined}>
            <span className="who">{row.name}</span>
            <span className="marks">
              {row.playerId === playerId ? <span className="you">You</span> : null}
              <span className="tally">
                {row.wins} {row.wins === 1 ? "win" : "wins"}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
