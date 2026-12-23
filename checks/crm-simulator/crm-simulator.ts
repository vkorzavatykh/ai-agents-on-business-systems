import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';

// A stand-in for the business system an agent writes to. A worker reaches it only over HTTP, so what it
// has stored does not depend on the worker: the worker can lose a response, crash and start again, and
// the changes are still here.

/** What a worker asks the CRM to store: a new discount for a customer. */
export type Change = {
  customerId: string;
  discountPercent: number;
};

/** A change the CRM has stored. The CRM numbers changes in the order it applies them. */
export type AppliedChange = { sequence: number } & Change;

/** The experimenter's side of the simulator: where it listens, what it has seen, and the fault switch. */
export type CrmSimulator = {
  /** Base URL of the HTTP API. A worker writes a change with `POST /changes`. */
  readonly url: string;
  /** Write requests received, whatever happened to them afterwards. */
  requestCount(): number;
  /** Changes applied, in the order they were applied. */
  appliedChanges(): AppliedChange[];
  /** The next valid change is stored, and then the connection is dropped without an answer. */
  loseNextResponse(): void;
  /** Stops the HTTP server. The stored changes go with it. */
  close(): Promise<void>;
};

export async function startCrmSimulator(): Promise<CrmSimulator> {
  let requests = 0;
  let responsesToLose = 0;
  const applied: AppliedChange[] = [];

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.method !== 'POST' || request.url !== '/changes') {
      reply(response, 404, { error: 'Not found' });
      return;
    }
    requests += 1;

    const change = parseChange(await text(request));
    if (change === undefined) {
      reply(response, 400, {
        error: 'Expected { customerId: string, discountPercent: number from 0 to 100 }',
      });
      return;
    }

    const stored: AppliedChange = { sequence: applied.length + 1, ...change };
    applied.push(stored);

    if (responsesToLose > 0) {
      // The change is stored. The caller sees a closed connection and cannot tell whether it was.
      responsesToLose -= 1;
      request.socket.destroy();
      return;
    }
    reply(response, 201, stored);
  }

  const server = createServer((request, response) => {
    handle(request, response).catch(() => response.destroy());
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    requestCount: () => requests,
    appliedChanges: () => applied.map((change) => ({ ...change })),
    loseNextResponse: () => {
      responsesToLose += 1;
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      }),
  };
}

function parseChange(body: string): Change | undefined {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const { customerId, discountPercent } = value as Record<string, unknown>;
  if (typeof customerId !== 'string' || customerId === '') {
    return undefined;
  }
  if (typeof discountPercent !== 'number' || discountPercent < 0 || discountPercent > 100) {
    return undefined;
  }
  return { customerId, discountPercent };
}

function reply(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}
