// Vendor-neutral error reporting. The app calls `reportError` from the error
// boundary and the global JS handler; where the report goes is decided by one
// registered sink, so a crash-reporting SDK (e.g. Sentry) can be added later in
// a single place without touching screens:
//
//   setErrorSink((report) => Sentry.captureException(report.error, { extra: report.context }));
//
// Privacy: family data (posts, check-ins, requests, names, emails)
// must never be sent. `scrub` removes obvious personal values from messages,
// and callers must only pass short, non-personal context such as a screen name.

export type ErrorContext = Record<string, string | number | boolean | undefined>;

export type ErrorReport = {
  error: Error;
  context: ErrorContext;
  fatal: boolean;
  at: string;
};

type Sink = (report: ErrorReport) => void;

const MAX_BUFFER = 20;
const buffer: ErrorReport[] = [];
let sink: Sink | null = null;

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const LONG_TOKEN = /\b[A-Za-z0-9_-]{32,}\b/g;

export function scrub(text: string): string {
  return text
    .replace(EMAIL, "[email]")
    .replace(UUID, "[id]")
    .replace(LONG_TOKEN, "[token]")
    .slice(0, 500);
}

export function toError(value: unknown): Error {
  if (value instanceof Error) return value;
  return new Error(typeof value === "string" ? value : "Unknown error");
}

export function setErrorSink(next: Sink | null): void {
  sink = next;
}

export function reportError(
  value: unknown,
  context: ErrorContext = {},
  fatal = false,
): ErrorReport {
  const original = toError(value);
  const safe = new Error(scrub(original.message));
  safe.name = original.name;
  safe.stack = original.stack ? scrub(original.stack) : undefined;

  const report: ErrorReport = {
    error: safe,
    context,
    fatal,
    at: new Date().toISOString(),
  };
  buffer.push(report);
  if (buffer.length > MAX_BUFFER) buffer.shift();

  try {
    if (sink) sink(report);
    else if (typeof __DEV__ !== "undefined" && __DEV__) console.error("[error]", safe.message);
  } catch {
    // Reporting must never throw into the app.
  }
  return report;
}

export function recentReports(): readonly ErrorReport[] {
  return buffer;
}

export function clearReports(): void {
  buffer.length = 0;
}

type GlobalErrorUtils = {
  getGlobalHandler?: () => (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void;
};

let installed = false;

/** Route uncaught JS errors through `reportError`, then to the default handler. */
export function installGlobalErrorHandlers(): void {
  if (installed) return;
  installed = true;
  const utils = (globalThis as unknown as { ErrorUtils?: GlobalErrorUtils }).ErrorUtils;
  if (!utils?.setGlobalHandler) return;
  const previous = utils.getGlobalHandler?.();
  utils.setGlobalHandler((error, isFatal) => {
    reportError(error, { source: "global" }, !!isFatal);
    previous?.(error, isFatal);
  });
}
