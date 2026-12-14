import { usePartySocket } from "partysocket/react";
import { useEffect, useState } from "react";
import { Bench } from "./bench";
import { gameScreens } from "./games/screens";
import type { GameScreenProps } from "./games/types";
import { games } from "../shared/games/registry";
import {
  createClientId,
  createRoomCode,
  normalizeRoomCode,
  parseClientId,
  parseServerMessage,
  type ClientMessage,
  type Player,
  type RoomState,
} from "../shared/protocol";

const NAME_KEY = "family-games-name";
const CLIENT_KEY = "family-games-client-id";
const NAME_LIMIT = 24;

function readClientId(): string {
  try {
    const existing = parseClientId(localStorage.getItem(CLIENT_KEY) ?? "");
    if (existing) return existing;
    const id = createClientId();
    localStorage.setItem(CLIENT_KEY, id);
    return id;
  } catch {
    return createClientId();
  }
}

function readRoomFromUrl(): string | null {
  const code = normalizeRoomCode(new URLSearchParams(window.location.search).get("room") ?? "");
  return code.length === 4 ? code : null;
}

function readTryFromUrl(): boolean {
  return new URLSearchParams(window.location.search).get("try") === "1";
}

function rememberRoom(code: string | null) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set("room", code);
  else url.searchParams.delete("room");
  url.searchParams.delete("try");
  window.history.pushState({}, "", url);
}

function rememberTry(on: boolean) {
  const url = new URL(window.location.href);
  url.searchParams.delete("room");
  if (on) url.searchParams.set("try", "1");
  else url.searchParams.delete("try");
  window.history.pushState({}, "", url);
}

export function App() {
  const [name, setName] = useState(() => sessionStorage.getItem(NAME_KEY) ?? "");
  const [codeDraft, setCodeDraft] = useState(() => readRoomFromUrl() ?? "");
  const [room, setRoom] = useState<string | null>(null);
  const [trying, setTrying] = useState(() => !readRoomFromUrl() && readTryFromUrl());
  const [clientId] = useState(readClientId);

  useEffect(() => {
    const onPopState = () => {
      const nextRoom = readRoomFromUrl();
      setRoom(nextRoom);
      setTrying(!nextRoom && readTryFromUrl());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    document.title = room ? `${room} · Family games` : trying ? "Try · Family games" : "Family games";
  }, [room, trying]);

  function enterRoom(code: string) {
    const trimmed = name.trim();
    if (!trimmed || code.length !== 4) return;
    sessionStorage.setItem(NAME_KEY, trimmed);
    setName(trimmed);
    rememberRoom(code);
    setRoom(code);
    setTrying(false);
  }

  function leaveRoom() {
    rememberRoom(null);
    setRoom(null);
    setTrying(false);
  }

  function enterTry() {
    rememberTry(true);
    setTrying(true);
  }

  function leaveTry() {
    rememberTry(false);
    setTrying(false);
  }

  if (room) {
    return <Room name={name.trim()} code={room} clientId={clientId} onLeave={leaveRoom} />;
  }

  if (trying) {
    return <Bench onLeave={leaveTry} />;
  }

  const trimmedName = name.trim();

  return (
    <main className="shell">
      <p className="eyebrow">Around the table</p>
      <h1>Family games</h1>
      <p className="lede">Pick a name, then open a room or step into one with a code.</p>
      <form
        className="card"
        onSubmit={(event) => {
          event.preventDefault();
          enterRoom(createRoomCode());
        }}
      >
        <label>
          Your name
          <input
            value={name}
            maxLength={NAME_LIMIT}
            autoComplete="nickname"
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <button type="submit" disabled={!trimmedName}>
          Create a room
        </button>
        <div className="divider">
          <span>or join</span>
        </div>
        <label>
          Room code
          <input
            value={codeDraft}
            inputMode="text"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={8}
            placeholder="ABCD"
            onChange={(event) => setCodeDraft(normalizeRoomCode(event.target.value))}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              enterRoom(codeDraft);
            }}
          />
        </label>
        <button
          type="button"
          className="secondary"
          disabled={!trimmedName || codeDraft.length !== 4}
          onClick={() => enterRoom(codeDraft)}
        >
          Join
        </button>
        <div className="divider">
          <span>or try</span>
        </div>
        <button type="button" className="secondary" onClick={enterTry}>
          Try a game
        </button>
      </form>
    </main>
  );
}

function Room({
  name,
  code,
  clientId,
  onLeave,
}: {
  name: string;
  code: string;
  clientId: string;
  onLeave: () => void;
}) {
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);

  const socket = usePartySocket({
    party: "game",
    room: code,
    onOpen() {
      setConnected(true);
    },
    onClose() {
      setConnected(false);
    },
    onMessage(event) {
      const message = parseServerMessage(String(event.data));
      if (message) setRoomState(message.state);
    },
  });

  useEffect(() => {
    const join: ClientMessage = { type: "join", name, clientId };
    const sendJoin = () => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(join));
    };
    sendJoin();
    socket.addEventListener("open", sendJoin);
    return () => socket.removeEventListener("open", sendJoin);
  }, [socket, name, clientId]);

  function send(message: ClientMessage) {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(message));
  }

  function chooseGame(gameId: string) {
    if (roomState?.gameId === gameId) return;
    send({ type: "choose", gameId });
  }

  const players = roomState?.players ?? [];
  const isHost = roomState?.hostId === clientId;
  const hostIsHere = players.some((player) => player.id === roomState?.hostId);
  const phaseLabel = roomState?.phase === "playing" ? "Playing" : roomState ? "Lobby" : "Room";
  const playing = roomState?.phase === "playing" && roomState.game;

  return (
    <main className={playing ? "shell wide" : "shell"}>
      <p className="eyebrow" aria-live="polite">
        {phaseLabel}
      </p>
      <h1 className="code" aria-label={`Room code ${code.split("").join(" ")}`}>
        {code}
      </h1>
      <p className="lede">
        {!roomState
          ? "Connecting to the room."
          : playing
            ? "Everyone in this room is on this round. Scores update together."
            : "On another device on this Wi-Fi, open the Network address from the terminal and enter this code. The host starts when everyone is here."}
      </p>
      {playing && roomState.game ? (
        <GamePanel
          gameId={roomState.game.id}
          view={roomState.game.state}
          playerId={clientId}
          hostId={roomState.hostId}
          hostHere={hostIsHere}
          sessionWins={roomState.sessionWins}
          sendMove={(move) => send({ type: "move", move })}
          onAgain={isHost && connected ? () => send({ type: "again" }) : undefined}
          onLobby={isHost && connected ? () => send({ type: "lobby" }) : undefined}
        />
      ) : (
        <section className="card" aria-live="polite">
          <h2>Here now</h2>
          {players.length === 0 ? (
            <p className="quiet">{connected ? "Joining…" : "Connecting…"}</p>
          ) : (
            <PlayerList players={players} hostId={roomState?.hostId ?? ""} selfId={clientId} />
          )}
          {roomState?.phase === "lobby" && players.length === 1 && isHost ? (
            <p className="quiet">Waiting for someone to join.</p>
          ) : null}
          {roomState?.phase === "lobby" ? (
            <GameChoices
              selectedId={roomState.gameId}
              isHost={isHost}
              connected={connected}
              onChoose={chooseGame}
            />
          ) : null}
          {roomState?.phase === "lobby" && isHost ? (
            <button type="button" onClick={() => send({ type: "start" })} disabled={!connected}>
              Start
            </button>
          ) : null}
          {roomState?.phase === "lobby" && !isHost ? (
            <p className="quiet">{hostIsHere ? "Waiting for the host to start." : "The host has left."}</p>
          ) : null}
          {roomState?.phase === "playing" && !roomState.game ? (
            <p className="quiet">This round is missing.</p>
          ) : null}
        </section>
      )}
      {playing ? (
        <section className="card">
          <h2>Here now</h2>
          <PlayerList players={players} hostId={roomState.hostId} selfId={clientId} />
        </section>
      ) : null}
      {!connected && players.length > 0 ? <p className="quiet">Reconnecting…</p> : null}
      <button type="button" className="secondary" onClick={onLeave}>
        Leave room
      </button>
    </main>
  );
}

function PlayerList({ players, hostId, selfId }: { players: Player[]; hostId: string; selfId: string }) {
  return (
    <ul className="players">
      {players.map((player) => (
        <li key={player.id}>
          <span className="who">{player.name}</span>
          <span className="marks">
            {player.id === hostId ? <span className="you">Host</span> : null}
            {player.id === selfId ? <span className="you">You</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function GameChoices({
  selectedId,
  isHost,
  connected,
  onChoose,
}: {
  selectedId: string;
  isHost: boolean;
  connected: boolean;
  onChoose: (gameId: string) => void;
}) {
  return (
    <>
      <h2>Game</h2>
      <ul className="choices">
        {games.map((game) => {
          const selected = game.id === selectedId;
          if (isHost) {
            return (
              <li key={game.id}>
                <button
                  type="button"
                  className="choice"
                  aria-pressed={selected}
                  disabled={!connected}
                  onClick={() => onChoose(game.id)}
                >
                  <span>{game.name}</span>
                  {selected ? <span className="you">Chosen</span> : null}
                </button>
              </li>
            );
          }
          return (
            <li key={game.id} className="choice" aria-current={selected ? "true" : undefined}>
              <span>{game.name}</span>
              {selected ? <span className="you">Chosen</span> : null}
            </li>
          );
        })}
      </ul>
    </>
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
