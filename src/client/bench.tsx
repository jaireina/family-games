import { useEffect, useState } from "react";
import { gameScreens } from "./games/screens";
import type { GameScreenProps } from "./games/types";
import { games, getGame } from "../shared/games/registry";
import type { Player } from "../shared/protocol";

const NAME_LIMIT = 24;

type Round = {
  gameId: string;
  players: Player[];
  actorId: string;
  state: unknown;
};

export function Bench({ onLeave }: { onLeave: () => void }) {
  const [gameId, setGameId] = useState(games[0]?.id ?? "");
  const [firstName, setFirstName] = useState("");
  const [secondName, setSecondName] = useState("");
  const [round, setRound] = useState<Round | null>(null);

  useEffect(() => {
    if (!round) return;
    const game = getGame(round.gameId);
    if (!game?.alarm || !game.tick) return;
    const when = game.alarm(round.state);
    if (when == null) return;
    const delay = Math.max(0, when - Date.now());
    const id = window.setTimeout(() => {
      const now = Math.max(Date.now(), when);
      setRound((current) => {
        if (!current || current.gameId !== game.id) return current;
        const module = getGame(current.gameId);
        if (!module?.tick) return current;
        const next = module.tick(current.state, now);
        if (next === current.state) return current;
        return { ...current, state: next };
      });
    }, delay);
    return () => window.clearTimeout(id);
  }, [round]);

  function startRound() {
    const game = getGame(gameId);
    const first = firstName.trim().slice(0, NAME_LIMIT);
    const second = secondName.trim().slice(0, NAME_LIMIT);
    if (!game || !first) return;
    const players: Player[] = [{ id: "bench-1", name: first }];
    if (second) players.push({ id: "bench-2", name: second });
    setRound({
      gameId: game.id,
      players,
      actorId: players[0].id,
      state: game.create(players),
    });
  }

  function playAgain() {
    setRound((current) => {
      if (!current) return current;
      const game = getGame(current.gameId);
      if (!game?.finished?.(current.state)) return current;
      const next = game.again?.(current.state, current.players) ?? game.create(current.players);
      return { ...current, state: next };
    });
  }

  function sendMove(actorId: string, move: unknown) {
    setRound((current) => {
      if (!current || current.actorId !== actorId) return current;
      const game = getGame(current.gameId);
      if (!game) return current;
      const parsed = game.parseMove(move);
      if (parsed == null) return current;
      const hostId = current.players[0]?.id ?? "";
      const next = game.apply(current.state, actorId, hostId, parsed);
      if (next === current.state) return current;
      return { ...current, state: next };
    });
  }

  if (!round) {
    const first = firstName.trim();
    return (
      <main className="shell">
        <p className="eyebrow">Try</p>
        <h1>Try a game</h1>
        <p className="lede">Play on this screen with one or two local names. Nothing is sent to a room.</p>
        <section className="card">
          <h2>Game</h2>
          {games.length === 0 ? (
            <p className="quiet">No games are registered.</p>
          ) : (
            <ul className="choices">
              {games.map((game) => {
                const selected = game.id === gameId;
                return (
                  <li key={game.id}>
                    <button
                      type="button"
                      className="choice"
                      aria-pressed={selected}
                      onClick={() => setGameId(game.id)}
                    >
                      <span>{game.name}</span>
                      {selected ? <span className="you">Chosen</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <label>
            First player
            <input
              value={firstName}
              maxLength={NAME_LIMIT}
              autoComplete="off"
              autoFocus
              onChange={(event) => setFirstName(event.target.value)}
            />
          </label>
          <label>
            Second player
            <input
              value={secondName}
              maxLength={NAME_LIMIT}
              autoComplete="off"
              placeholder="Optional"
              onChange={(event) => setSecondName(event.target.value)}
            />
          </label>
          <button type="button" onClick={startRound} disabled={!first || !gameId}>
            Start
          </button>
        </section>
        <button type="button" className="secondary" onClick={onLeave}>
          Back
        </button>
      </main>
    );
  }

  const game = getGame(round.gameId);
  const hostId = round.players[0]?.id ?? "";
  const two = round.players.length > 1;

  return (
    <main className={two ? "shell wide" : "shell"}>
      <p className="eyebrow">Trying</p>
      <h1>{game?.name ?? "Game"}</h1>
      <p className="lede">
        {two
          ? "Both seats are on this screen. The room is not involved."
          : "This round stays on this screen. The room is not involved."}
      </p>
      <div className={two ? "bench-views two" : "bench-views"}>
        {round.players.map((player) => {
          const acting = player.id === round.actorId;
          return (
            <section key={player.id} aria-label={player.name}>
              <div className="seat-head">
                <h2>{player.name}</h2>
                {acting ? (
                  <span className="you">Playing</span>
                ) : (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setRound((current) => (current ? { ...current, actorId: player.id } : current))}
                  >
                    Play as {player.name}
                  </button>
                )}
              </div>
              <GamePanel
                gameId={round.gameId}
                view={game ? game.view(round.state, player.id) : round.state}
                playerId={player.id}
                hostId={hostId}
                hostHere
                interactive={acting}
                sendMove={(move) => sendMove(player.id, move)}
                onAgain={player.id === hostId ? playAgain : undefined}
              />
            </section>
          );
        })}
      </div>
      <button type="button" className="secondary" onClick={onLeave}>
        Back
      </button>
    </main>
  );
}

function GamePanel({ gameId, ...props }: GameScreenProps & { gameId: string }) {
  const Screen = gameScreens[gameId];
  if (!Screen) {
    return (
      <section className="card">
        <p className="quiet">This game is not on this screen.</p>
      </section>
    );
  }
  return <Screen {...props} />;
}
