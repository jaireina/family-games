import { routePartykitRequest, Server, type Connection } from "partyserver";
import { defaultGameId, getGame } from "../shared/games/registry";
import { parseClientMessage, type RoomState, type ServerMessage, type SessionWin } from "../shared/protocol";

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
    sessionWins: [],
    winsRecorded: false,
  };
}

export class GameRoom extends Server<Env> {
  #state: RoomState = freshRoom();
  /** Live socket id → stable client id from that device. */
  #seats = new Map<string, string>();

  override async onMessage(connection: Connection, message: string | ArrayBuffer | ArrayBufferView) {
    if (typeof message !== "string") return;
    const action = parseClientMessage(message);
    if (!action) return;

    if (action.type === "join") {
      this.#join(connection.id, action.name, action.clientId);
      this.#skipAway();
      this.#recordWinsIfNeeded();
      this.#broadcast();
      await this.#arm();
      return;
    }

    const playerId = this.#playerId(connection.id);
    if (!playerId) return;

    if (action.type === "choose") {
      this.#choose(playerId, action.gameId);
      return;
    }

    if (action.type === "start") {
      if (this.#start(playerId)) await this.#arm();
      return;
    }

    if (action.type === "again") {
      if (this.#again(playerId)) await this.#arm();
      return;
    }

    if (action.type === "lobby") {
      if (this.#lobby(playerId)) await this.#arm();
      return;
    }

    if (this.#move(playerId, action.move)) await this.#arm();
  }

  override async onAlarm() {
    const current = this.#state.game;
    if (this.#state.phase !== "playing" || !current) return;
    const game = getGame(current.id);
    if (!game?.tick) return;
    const next = game.tick(current.state, Date.now());
    if (next !== current.state) this.#state.game = { id: current.id, state: next };
    this.#skipAway();
    this.#recordWinsIfNeeded();
    this.#broadcast();
    await this.#arm();
  }

  override async onClose(connection: Connection) {
    const current = this.getConnection(connection.id);
    if (current && current !== connection) return;
    const clientId = this.#seats.get(connection.id);
    this.#seats.delete(connection.id);
    if (!clientId) return;
    if (this.#presentIds().includes(clientId)) return;

    const nextPlayers = this.#state.players.filter((player) => player.id !== clientId);
    if (nextPlayers.length === this.#state.players.length) {
      this.#skipAway();
      this.#broadcast();
      await this.#arm();
      return;
    }
    if (nextPlayers.length === 0) {
      this.#state = freshRoom();
      this.#seats.clear();
      await this.ctx.storage.deleteAlarm();
      return;
    }
    this.#state.players = nextPlayers;
    this.#skipAway();
    this.#broadcast();
    await this.#arm();
  }

  #playerId(connectionId: string): string | undefined {
    return this.#seats.get(connectionId);
  }

  #presentIds(): string[] {
    const ids = new Set<string>();
    for (const connection of this.getConnections()) {
      const id = this.#seats.get(connection.id);
      if (id) ids.add(id);
    }
    return [...ids];
  }

  #skipAway() {
    const current = this.#state.game;
    if (this.#state.phase !== "playing" || !current) return;
    const game = getGame(current.id);
    if (!game?.leave) return;
    const next = game.leave(current.state, this.#presentIds());
    if (next === current.state) return;
    this.#state.game = { id: current.id, state: next };
  }

  #syncSessionWins() {
    const byId = new Map(this.#state.sessionWins.map((row) => [row.playerId, row]));
    const next: SessionWin[] = [];
    for (const player of this.#state.players) {
      const existing = byId.get(player.id);
      next.push({
        playerId: player.id,
        name: player.name,
        wins: existing?.wins ?? 0,
      });
    }
    this.#state.sessionWins = next;
  }

  #recordWinsIfNeeded() {
    const current = this.#state.game;
    if (this.#state.phase !== "playing" || !current || this.#state.winsRecorded) return;
    const game = getGame(current.id);
    if (!game?.finished?.(current.state)) return;
    this.#syncSessionWins();
    const winners = game.winners?.(current.state) ?? [];
    for (const winner of winners) {
      const row = this.#state.sessionWins.find((item) => item.playerId === winner.playerId);
      if (row) row.wins += 1;
      else this.#state.sessionWins.push({ playerId: winner.playerId, name: winner.name, wins: 1 });
    }
    this.#state.winsRecorded = true;
  }

  #join(connectionId: string, name: string, clientId: string) {
    this.#seats.set(connectionId, clientId);
    const existing = this.#state.players.find((player) => player.id === clientId);
    if (existing) {
      existing.name = name;
      this.#syncSessionWins();
      return;
    }
    if (this.#state.players.length === 0) {
      this.#state = {
        players: [{ id: clientId, name }],
        hostId: clientId,
        phase: "lobby",
        gameId: defaultGameId(),
        game: null,
        sessionWins: [{ playerId: clientId, name, wins: 0 }],
        winsRecorded: false,
      };
      return;
    }
    this.#state.players.push({ id: clientId, name });
    this.#syncSessionWins();
  }

  #choose(playerId: string, gameId: string) {
    if (playerId !== this.#state.hostId || this.#state.phase !== "lobby") return;
    if (!getGame(gameId) || this.#state.gameId === gameId) return;
    this.#state.gameId = gameId;
    this.#broadcast();
  }

  #start(playerId: string): boolean {
    if (playerId !== this.#state.hostId || this.#state.phase !== "lobby") return false;
    const game = getGame(this.#state.gameId) ?? getGame(defaultGameId());
    if (!game) return false;
    this.#syncSessionWins();
    this.#state.phase = "playing";
    this.#state.gameId = game.id;
    this.#state.game = { id: game.id, state: game.create(this.#state.players) };
    this.#state.winsRecorded = false;
    this.#broadcast();
    return true;
  }

  #again(playerId: string): boolean {
    const current = this.#state.game;
    if (playerId !== this.#state.hostId || this.#state.phase !== "playing" || !current) return false;
    const game = getGame(current.id);
    if (!game?.finished?.(current.state)) return false;
    this.#recordWinsIfNeeded();
    const next = game.again?.(current.state, this.#state.players) ?? game.create(this.#state.players);
    this.#state.game = { id: game.id, state: next };
    this.#state.winsRecorded = false;
    this.#broadcast();
    return true;
  }

  #lobby(playerId: string): boolean {
    const current = this.#state.game;
    if (playerId !== this.#state.hostId || this.#state.phase !== "playing" || !current) return false;
    const game = getGame(current.id);
    if (!game?.finished?.(current.state)) return false;
    this.#recordWinsIfNeeded();
    this.#state.phase = "lobby";
    this.#state.game = null;
    this.#state.winsRecorded = false;
    this.#broadcast();
    return true;
  }

  #move(playerId: string, move: unknown): boolean {
    const current = this.#state.game;
    if (this.#state.phase !== "playing" || !current) return false;
    const game = getGame(current.id);
    if (!game) return false;
    const parsed = game.parseMove(move);
    if (parsed === null) return false;
    const next = game.apply(current.state, playerId, this.#state.hostId, parsed);
    if (next === current.state) return false;
    this.#state.game = { id: current.id, state: next };
    this.#recordWinsIfNeeded();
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
      const playerId = this.#playerId(connection.id) ?? connection.id;
      const view = game ? game.view(current.state, playerId) : current.state;
      const message: ServerMessage = {
        type: "state",
        state: {
          players: this.#state.players,
          hostId: this.#state.hostId,
          phase: this.#state.phase,
          gameId: this.#state.gameId,
          game: { id: current.id, state: view },
          sessionWins: this.#state.sessionWins,
          winsRecorded: this.#state.winsRecorded,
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
