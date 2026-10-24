import { routePartykitRequest, Server, type Connection } from "partyserver";
import { defaultGameId, getGame } from "../shared/games/registry";
import { parseClientMessage, type RoomState, type ServerMessage } from "../shared/protocol";

interface Env extends Record<string, unknown> {
  Game: DurableObjectNamespace<GameRoom>;
}

function freshRoom(): RoomState {
  return {
    players: [],
    hostId: "",
    phase: "lobby",
    gameId: defaultGameId(),
    game: null,
  };
}

export class GameRoom extends Server<Env> {
  #state: RoomState = freshRoom();

  override async onMessage(connection: Connection, message: string | ArrayBuffer | ArrayBufferView) {
    if (typeof message !== "string") return;
    const action = parseClientMessage(message);
    if (!action) return;

    if (action.type === "join") {
      this.#join(connection.id, action.name);
      this.#broadcast();
      return;
    }

    if (action.type === "choose") {
      this.#choose(connection.id, action.gameId);
      return;
    }

    if (action.type === "start") {
      if (this.#start(connection.id)) await this.#arm();
      return;
    }

    if (action.type === "again") {
      if (this.#again(connection.id)) await this.#arm();
      return;
    }

    if (action.type === "lobby") {
      if (this.#lobby(connection.id)) await this.#arm();
      return;
    }

    if (this.#move(connection.id, action.move)) await this.#arm();
  }

  override async onAlarm() {
    const current = this.#state.game;
    if (this.#state.phase !== "playing" || !current) return;
    const game = getGame(current.id);
    if (!game?.tick) return;
    const next = game.tick(current.state, Date.now());
    if (next === current.state) {
      await this.#arm();
      return;
    }
    this.#state.game = { id: current.id, state: next };
    this.#broadcast();
    await this.#arm();
  }

  override async onClose(connection: Connection) {
    const current = this.getConnection(connection.id);
    if (current && current !== connection) return;
    const nextPlayers = this.#state.players.filter((player) => player.id !== connection.id);
    if (nextPlayers.length === this.#state.players.length) return;
    if (nextPlayers.length === 0) {
      this.#state = freshRoom();
      await this.ctx.storage.deleteAlarm();
      return;
    }
    this.#state.players = nextPlayers;
    this.#broadcast();
  }

  #join(connectionId: string, name: string) {
    const existing = this.#state.players.find((player) => player.id === connectionId);
    if (existing) {
      existing.name = name;
      return;
    }
    if (this.#state.players.length === 0) {
      this.#state = {
        players: [{ id: connectionId, name }],
        hostId: connectionId,
        phase: "lobby",
        gameId: defaultGameId(),
        game: null,
      };
      return;
    }
    this.#state.players.push({ id: connectionId, name });
  }

  #choose(connectionId: string, gameId: string) {
    if (connectionId !== this.#state.hostId || this.#state.phase !== "lobby") return;
    if (!getGame(gameId) || this.#state.gameId === gameId) return;
    this.#state.gameId = gameId;
    this.#broadcast();
  }

  #start(connectionId: string): boolean {
    if (connectionId !== this.#state.hostId || this.#state.phase !== "lobby") return false;
    const game = getGame(this.#state.gameId) ?? getGame(defaultGameId());
    if (!game) return false;
    this.#state.phase = "playing";
    this.#state.gameId = game.id;
    this.#state.game = { id: game.id, state: game.create(this.#state.players) };
    this.#broadcast();
    return true;
  }

  #again(connectionId: string): boolean {
    const current = this.#state.game;
    if (connectionId !== this.#state.hostId || this.#state.phase !== "playing" || !current) return false;
    const game = getGame(current.id);
    if (!game?.finished?.(current.state)) return false;
    this.#state.game = { id: game.id, state: game.create(this.#state.players) };
    this.#broadcast();
    return true;
  }

  #lobby(connectionId: string): boolean {
    const current = this.#state.game;
    if (connectionId !== this.#state.hostId || this.#state.phase !== "playing" || !current) return false;
    const game = getGame(current.id);
    if (!game?.finished?.(current.state)) return false;
    this.#state.phase = "lobby";
    this.#state.game = null;
    this.#broadcast();
    return true;
  }

  #move(connectionId: string, move: unknown): boolean {
    const current = this.#state.game;
    if (this.#state.phase !== "playing" || !current) return false;
    const game = getGame(current.id);
    if (!game) return false;
    const parsed = game.parseMove(move);
    if (parsed === null) return false;
    const next = game.apply(current.state, connectionId, this.#state.hostId, parsed);
    if (next === current.state) return false;
    this.#state.game = { id: game.id, state: next };
    this.#broadcast();
    return true;
  }

  async #arm() {
    const current = this.#state.game;
    if (this.#state.phase !== "playing" || !current) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const game = getGame(current.id);
    const when = game?.alarm?.(current.state) ?? null;
    if (when == null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(when);
  }

  #broadcast() {
    const current = this.#state.game;
    if (this.#state.phase !== "playing" || !current) {
      const message: ServerMessage = { type: "state", state: this.#state };
      this.broadcast(JSON.stringify(message));
      return;
    }

    const game = getGame(current.id);
    for (const connection of this.getConnections()) {
      const view = game ? game.view(current.state, connection.id) : current.state;
      const message: ServerMessage = {
        type: "state",
        state: {
          players: this.#state.players,
          hostId: this.#state.hostId,
          phase: this.#state.phase,
          gameId: this.#state.gameId,
          game: { id: current.id, state: view },
        },
      };
      try {
        connection.send(JSON.stringify(message));
      } catch {
        // The socket can close between listing connections and sending.
      }
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return (await routePartykitRequest(request, env)) ?? new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
