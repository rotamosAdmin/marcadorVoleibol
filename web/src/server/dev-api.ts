// Adaptador de `npm run dev`, que no tiene las funciones de Vercel: `vite.config.ts` sirve `/api/` con
// este middleware. Usa las mismas rutas y el mismo envoltorio que `vercel.ts`, con una base de datos en
// memoria que se vacía al parar el servidor.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { liveApi, type Client } from './live-api';
import { route } from './live-router';
import { Clock, MemoryLimits, MemoryStore } from './memory-store';
import { networkOf } from './rate-limits';

export function devLiveApi() {
  const clock = new Clock();
  const api = liveApi({ store: new MemoryStore(clock), limits: new MemoryLimits(clock) });
  return (incoming: IncomingMessage, outgoing: ServerResponse, next: (error?: unknown) => void) => {
    if (!incoming.url?.startsWith('/api/')) return next();
    handle(incoming, outgoing).catch(next);
  };

  async function handle(incoming: IncomingMessage, outgoing: ServerResponse): Promise<void> {
    // El reloj de la base de datos simulada sigue la hora real, para que caduquen los límites.
    clock.ms = Date.now();
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(chunk as Buffer);
    const headers = new Headers();
    for (const [name, value] of Object.entries(incoming.headers)) {
      for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) {
        headers.append(name, item);
      }
    }
    const method = incoming.method ?? 'GET';
    const request = new Request(`http://localhost${incoming.url}`, {
      method,
      headers,
      ...(method === 'GET' || method === 'HEAD' ? {} : { body: Buffer.concat(chunks) }),
    });
    const response = await route(() => api, request, clientOfSocket(incoming.socket.remoteAddress));
    outgoing.statusCode = response.status;
    response.headers.forEach((value, name) => outgoing.setHeader(name, value));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  }
}

/** En local no hay proxy: la red de quien llama es la de la conexión. */
export function clientOfSocket(address: string | undefined): Client {
  return { origin: networkOf(address ?? 'unknown') };
}
