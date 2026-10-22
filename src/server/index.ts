import { routePartykitRequest, Server, type Connection } from "partyserver";
import { parseClientMessage, type Player, type ServerMessage } from "../shared/protocol";

interface Env extends Record<string, unknown> {
  Game: DurableObjectNamespace<GameRoom>;
}

export class GameRoom extends Server<Env> {
  #players = new Map<string, Player>();

  override onMessage(connection: Connection, message: string | ArrayBuffer | ArrayBufferView) {
    if (typeof message !== "string") return;
    const join = parseClientMessage(message);
    if (!join) return;
    this.#players.set(connection.id, { id: connection.id, name: join.name });
    this.#broadcastState();
  }

  override onClose(connection: Connection) {
    const current = this.getConnection(connection.id);
    if (current && current !== connection) return;
    if (!this.#players.delete(connection.id)) return;
    this.#broadcastState();
  }

  #broadcastState() {
    const message: ServerMessage = {
      type: "state",
      state: { players: [...this.#players.values()] },
    };
    this.broadcast(JSON.stringify(message));
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return (await routePartykitRequest(request, env)) ?? new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
