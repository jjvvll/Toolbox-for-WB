// Where each client's saved data lives in localStorage. Split out of active-client.ts, which also holds
// React hooks, so that server code (the extension's /api/companion route) can use the palette parser too.

const KEY = "client:active";

export function getActiveClient(): string | null {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

/**
 * The storage key for a client's copy of something. With no client it's the base key, which
 * is also where everything was saved before clients had their own.
 */
export const clientKey = (base: string, client: string | null = getActiveClient()) => (client ? `${base}:client:${client}` : base);

/** What's saved per client. */
export const CLIENT_DATA_KINDS = ["palette", "timer"] as const;
export type ClientDataKind = (typeof CLIENT_DATA_KINDS)[number];
/** The localStorage key of each kind, with no client (see clientKey). */
export const CLIENT_DATA_BASES: Record<ClientDataKind, string> = { palette: "color-palette:v1", timer: "client-timer" };

/** Where a client's palette or timer is saved in this browser (default: the open client's). */
export const dataKey = (kind: ClientDataKind, client?: string | null) => clientKey(CLIENT_DATA_BASES[kind], client);
