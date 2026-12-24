// Your Firebase project's web config. It's safe to commit: it only says which
// project to talk to. firestore.rules is what keeps each person's data private.
// Paste yours in place of null to switch sync on (see "Sync" in the README).

export type SyncConfig = { apiKey: string; authDomain: string; projectId: string; appId?: string };

const PROJECT: SyncConfig | null = null;

/** Set only by automated tests, which run against a local copy of Firebase. */
export const EMULATED = process.env.NEXT_PUBLIC_SYNC_EMULATOR === "1";

export const SYNC_CONFIG: SyncConfig | null = EMULATED
  ? { apiKey: "test", authDomain: "localhost", projectId: "demo-travel-book" }
  : PROJECT;
