import { makeSupabaseRooms } from "./supabaseRooms";
import { getSupabase } from "./supabaseClient";
import type { JoinInput, RoomsBackend, RoomState, Unwatch } from "./roomTypes";

import { RoomError } from "./roomTypes";
export { RoomError };
export type { RoomInfo, RoomPlayer, RoomState } from "./roomTypes";
export { rankRoomPlayers } from "./roomRank";

// ---------------------------------------------------------------------------
// Provider selection — pure function, exported for unit testing
// ---------------------------------------------------------------------------

export type RoomsProviderResult = {
  provider: "supabase" | "firebase";
  reason: string;
};

/**
 * Pure, so it is unit tested. Decides which Rooms backend a build should use
 * based on the three relevant environment values, and returns a machine
 * readable reason that the UI and the startup diagnostic can display.
 */
export function selectRoomsProvider(
  roomsProviderVar: string | undefined,
  supabaseUrl: string | undefined,
  supabaseAnonKey: string | undefined,
): RoomsProviderResult {
  if (roomsProviderVar !== "supabase") {
    if (!roomsProviderVar) {
      return { provider: "firebase", reason: "provider_variable_missing" };
    }
    return { provider: "firebase", reason: "provider_not_supabase" };
  }
  if (!supabaseUrl) {
    return { provider: "firebase", reason: "supabase_url_missing" };
  }
  if (!supabaseAnonKey) {
    return { provider: "firebase", reason: "supabase_key_missing" };
  }
  return { provider: "supabase", reason: "supabase_selected" };
}

// ---------------------------------------------------------------------------
// Descriptions keyed by reason — used by the startup log and the UI
// ---------------------------------------------------------------------------

const REASON_DESCRIPTIONS: Record<string, string> = {
  supabase_selected: "Rooms backend: Supabase (all variables present)",
  provider_variable_missing: "Rooms backend: Firebase (VITE_ROOMS_PROVIDER is not set)",
  provider_not_supabase: "Rooms backend: Firebase (VITE_ROOMS_PROVIDER is not \"supabase\")",
  supabase_url_missing: "Rooms backend: Firebase (VITE_SUPABASE_URL is missing)",
  supabase_key_missing: "Rooms backend: Firebase (VITE_SUPABASE_ANON_KEY is missing)",
};

export function reasonDescription(reason: string): string {
  return REASON_DESCRIPTIONS[reason] ?? "Rooms backend: unknown (" + reason + ")";
}

// ---------------------------------------------------------------------------
// Module scope selection — behaviour for every working configuration unchanged
// ---------------------------------------------------------------------------

const env = import.meta.env;

const selection = selectRoomsProvider(
  env.VITE_ROOMS_PROVIDER,
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY,
);

/** Rooms stay on Firebase unless VITE_ROOMS_PROVIDER=supabase and the Supabase variables are present. */
export const roomsProvider: "firebase" | "supabase" = selection.provider;

/** Machine readable reason for the current provider selection. */
export const roomsProviderReason: string = selection.reason;

// Debug only startup diagnostic — never fires in production builds
if (import.meta.env.DEV) {
  // eslint-disable-next-line no-console
  console.log("[Rooms]", reasonDescription(selection.reason));
}

const backend: RoomsBackend = roomsProvider === "supabase"
  ? makeSupabaseRooms({
    configured: true,
    getClient: getSupabase
  })
  : makeFirebaseRooms();

/** Firebase loads only when a room is used, so its library is out of the startup bundle. */
function makeFirebaseRooms(): RoomsBackend {
  const fb = () => import("./firebase");
  return {
    configured: () => Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID),
    join: async (code, input: JoinInput) => {
      try { return await (await fb()).joinOrCreateRoom(code, input); }
      catch (e) {
        // Firebase already words these for the player; surface them instead of the generic "unavailable" notice
        throw e instanceof Error && /different game|room is full|six-character/i.test(e.message) ? new RoomError(e.message) : e;
      }
    },
    watch: (code, cb): Unwatch => {
      let stop: Unwatch | null = null, stopped = false;
      void fb().then((m) => { if (!stopped) stop = m.watchRoom(code, cb); }).catch(() => { if (!stopped) cb(null); });
      return () => { stopped = true; stop?.(); };
    },
    submitScore: async (code, score, maxScore, perfect) => (await fb()).submitRoomScore(code, score, maxScore, perfect),
    leave: async (code) => (await fb()).leaveRoom(code)
  };
}

export const multiplayerConfigured = (): boolean => backend.configured();
export const joinOrCreateRoom = (code: string, input: JoinInput): Promise<RoomState> => backend.join(code, input);
export const watchRoom = (code: string, callback: (room: RoomState | null) => void): Unwatch => backend.watch(code, callback);
export const submitRoomScore = (code: string, score: number, maxScore: number, perfect: boolean): Promise<void> => backend.submitScore(code, score, maxScore, perfect);
export const leaveRoom = (code: string): Promise<void> => backend.leave(code);
