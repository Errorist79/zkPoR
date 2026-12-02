/**
 * The listener.
 *
 * It binds the loopback address. A reverse proxy on the same machine publishes
 * it. The proxy holds the public name, the certificate, and the request limits.
 */

import { createServer } from "node:http";
import type { Server } from "node:http";
import { LOOPBACK_HOST } from "@zkpor/sdk";
import type { Reader } from "./reads.js";
import { responseHeaders, route } from "./routes.js";

export function openExplorer(input: { port: number; reader: Reader }): Promise<Server> {
  const server = createServer((request, response) => {
    const method = request.method ?? "GET";
    route({ method, target: request.url ?? "/" }, input.reader)
      .then((answered) => {
        response.writeHead(answered.status, responseHeaders(answered));
        response.end(method === "HEAD" ? undefined : answered.body);
      })
      .catch(() => {
        // The route answers every failure that it can describe, so this
        // branch leaves the connection without an answer.
        response.destroy();
      });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen({ host: LOOPBACK_HOST, port: input.port }, () => {
      resolve(server);
    });
  });
}
