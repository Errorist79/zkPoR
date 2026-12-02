/**
 * The record of what this process did.
 *
 * One event is one line of JSON on the standard error stream. Every event is a
 * member of the union below, so no caller can write a field that this file
 * does not declare. The explorer reads public records only, and the log still
 * holds no query text, because a reader typed it.
 */

export type LogEvent =
  | {
      event: "process.started";
      host: string;
      port: number;
      network: string;
      rpc_origin: string;
      generations: number;
    }
  | { event: "process.refused"; error: string }
  | { event: "request.answered"; method: string; page: string; status: number; ms: number }
  | { event: "request.failed"; method: string; page: string; error: string }
  | { event: "chain.failed"; call: string; registry: string; error: string };

/** Writes one event. */
export type Log = (event: LogEvent) => void;

/** A log that writes each event as one line through the writer that the caller names. */
export function openLog(write: (line: string) => void, now: () => Date = () => new Date()): Log {
  return (event) => {
    write(`${JSON.stringify({ time: now().toISOString(), ...event })}\n`);
  };
}

/** A log that writes nothing. */
export const SILENT_LOG: Log = () => {};
