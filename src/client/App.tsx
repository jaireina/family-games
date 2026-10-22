import { usePartySocket } from "partysocket/react";
import { useEffect, useState } from "react";
import {
  createRoomCode,
  normalizeRoomCode,
  parseServerMessage,
  type ClientMessage,
  type Player,
} from "../shared/protocol";

const NAME_KEY = "family-games-name";
const NAME_LIMIT = 24;

function readRoomFromUrl(): string | null {
  const code = normalizeRoomCode(new URLSearchParams(window.location.search).get("room") ?? "");
  return code.length === 4 ? code : null;
}

function rememberRoom(code: string | null) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set("room", code);
  else url.searchParams.delete("room");
  window.history.pushState({}, "", url);
}

export function App() {
  const [name, setName] = useState(() => sessionStorage.getItem(NAME_KEY) ?? "");
  const [codeDraft, setCodeDraft] = useState(() => readRoomFromUrl() ?? "");
  const [room, setRoom] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => setRoom(readRoomFromUrl());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    document.title = room ? `${room} · Family games` : "Family games";
  }, [room]);

  function enterRoom(code: string) {
    const trimmed = name.trim();
    if (!trimmed || code.length !== 4) return;
    sessionStorage.setItem(NAME_KEY, trimmed);
    setName(trimmed);
    rememberRoom(code);
    setRoom(code);
  }

  function leaveRoom() {
    rememberRoom(null);
    setRoom(null);
  }

  if (room) {
    return <Room name={name.trim()} code={room} onLeave={leaveRoom} />;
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
      </form>
    </main>
  );
}

function Room({ name, code, onLeave }: { name: string; code: string; onLeave: () => void }) {
  const [players, setPlayers] = useState<Player[]>([]);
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
      if (message) setPlayers(message.state.players);
    },
  });

  useEffect(() => {
    const join: ClientMessage = { type: "join", name };
    const sendJoin = () => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(join));
    };
    sendJoin();
    socket.addEventListener("open", sendJoin);
    return () => socket.removeEventListener("open", sendJoin);
  }, [socket, name]);

  return (
    <main className="shell">
      <p className="eyebrow">Room</p>
      <h1 className="code" aria-label={`Room code ${code.split("").join(" ")}`}>
        {code}
      </h1>
      <p className="lede">
        On another device on this Wi-Fi, open the Network address from the terminal and enter this
        code.
      </p>
      <section className="card" aria-live="polite">
        <h2>Here now</h2>
        {players.length === 0 ? (
          <p className="quiet">{connected ? "Joining…" : "Connecting…"}</p>
        ) : (
          <ul className="players">
            {players.map((player) => (
              <li key={player.id}>
                <span>{player.name}</span>
                {player.id === socket.id ? <span className="you">You</span> : null}
              </li>
            ))}
          </ul>
        )}
        {players.length === 1 ? <p className="quiet">Waiting for someone to join.</p> : null}
        {!connected && players.length > 0 ? <p className="quiet">Reconnecting…</p> : null}
      </section>
      <button type="button" className="secondary" onClick={onLeave}>
        Leave room
      </button>
    </main>
  );
}
