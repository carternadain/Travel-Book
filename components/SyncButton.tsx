"use client";

import { useEffect, useState } from "react";
import { Cloud, CloudAlert, CloudCheck, CloudOff, Loader2, LogOut } from "lucide-react";
import { hasAccounts, loadSync, rememberSync, resumeSync, useSyncStatus, type SyncStatus } from "@/lib/sync/status";
import { PairPanel } from "./PairPanel";
import { inputClass, Labeled, Sheet } from "./Sheet";
import { Button } from "./ui";

export const LABEL: Record<SyncStatus["phase"], string> = {
  off: "Sync is off",
  signedout: "Sync is off",
  connecting: "Connecting",
  waiting: "Waiting for your other device",
  syncing: "Syncing",
  synced: "Up to date",
  offline: "Offline. Your changes sync when you're back.",
  error: "Sync problem",
};

/** Cloud icon in the nav: shows sync state, opens sign-in or account details. */
export function SyncButton({ className }: { className: string }) {
  const s = useSyncStatus();
  const [open, setOpen] = useState(false);
  const on = !!s.email || !!s.mode;
  const Icon = !on ? Cloud : s.phase === "error" ? CloudAlert : s.phase === "offline" ? CloudOff : s.phase === "synced" ? CloudCheck : s.phase === "waiting" ? Cloud : Loader2;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Sync: ${LABEL[s.phase]}`} title={LABEL[s.phase]} className={className}>
        <Icon size={18} aria-hidden className={Icon === Loader2 ? "animate-spin" : s.phase === "error" && on ? "text-accent-ink" : on ? "text-sea" : ""} />
      </button>
      <Sheet open={open} title={s.email ? "Sync" : "Sync your phone and PC"} onClose={() => setOpen(false)}>
        {s.mode || !hasAccounts ? <PairPanel s={s} /> : on ? <Account s={s} /> : <SignIn />}
      </Sheet>
    </>
  );
}

/** Picks sync back up on every visit once you've set it up. */
export function SyncResume() {
  useEffect(resumeSync, []);
  return null;
}

function Account({ s }: { s: SyncStatus }) {
  return (
    <div>
      <p className="font-display text-2xl" role="status">
        {LABEL[s.phase]}
      </p>
      <p className="mt-1 text-dim">
        {s.error ?? (s.waiting ? `${s.waiting} photo${s.waiting === 1 ? " is" : "s are"} still uploading from your other device.` : "Changes show up on your other devices within a few seconds.")}
      </p>
      <p className="mt-5 text-sm text-dim">
        Signed in as <span className="font-semibold text-txt [overflow-wrap:anywhere]">{s.email}</span>
      </p>
      <Button
        variant="ghost"
        className="mt-4"
        onClick={async () => {
          await (await loadSync()).signOut();
          rememberSync(false);
        }}
      >
        <LogOut size={16} aria-hidden /> Sign out
      </Button>
      <p className="mt-2 text-xs text-dim">Signing out keeps your book on this device. It just stops syncing.</p>
    </div>
  );
}

function explain(code: string) {
  if (/invalid-credential|wrong-password|user-not-found/.test(code)) return "That email and password don't match an account. New here? Choose Create account.";
  if (/email-already-in-use/.test(code)) return "There's already an account with that email. Choose Sign in instead.";
  if (/weak-password/.test(code)) return "Use at least 6 characters for the password.";
  if (/invalid-email/.test(code)) return "That email doesn't look right.";
  if (/too-many-requests/.test(code)) return "Too many tries. Wait a few minutes and try again.";
  if (/operation-not-allowed|configuration-not-found/.test(code)) return "Email sign-in isn't switched on in Firebase yet.";
  if (/network/.test(code)) return "Couldn't reach the server. Check your connection.";
  return "That didn't work. Try again in a moment.";
}

function SignIn() {
  const [mode, setMode] = useState<"in" | "up">("up");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const attempt = async (fn: (m: Awaited<ReturnType<typeof loadSync>>) => Promise<unknown>, done = "") => {
    setBusy(true);
    setMsg("");
    try {
      await fn(await loadSync());
      setMsg(done);
      return true;
    } catch (e) {
      setMsg(explain((e as { code?: string }).code ?? "network"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await attempt((m) => (mode === "up" ? m.signUp(email.trim(), password) : m.signIn(email.trim(), password)))) rememberSync(true);
      }}
    >
      <p className="text-dim">
        {mode === "up"
          ? "Create one account, then sign in with it on your other device. Everything already in this book comes with you."
          : "Sign in with the account you made on your other device. This book and that one are combined; nothing is thrown away."}
      </p>
      <Labeled label="Email">
        <input data-autofocus type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
      </Labeled>
      <Labeled label="Password">
        <input
          type="password"
          required
          minLength={6}
          autoComplete={mode === "up" ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
        />
      </Labeled>
      <p className="min-h-5 text-sm font-medium text-accent-ink" role="alert">
        {msg}
      </p>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} {mode === "up" ? "Create account" : "Sign in"}
      </Button>
      <div className="flex flex-wrap justify-between gap-x-4">
        <button type="button" onClick={() => (setMode(mode === "up" ? "in" : "up"), setMsg(""))} className="min-h-11 text-sm font-semibold text-accent-ink hover:underline">
          {mode === "up" ? "I already have an account" : "Create an account instead"}
        </button>
        {mode === "in" && (
          <button
            type="button"
            disabled={!email.includes("@") || busy}
            onClick={() => attempt((m) => m.resetPassword(email.trim()), "If that account exists, a reset link is on its way.")}
            className="min-h-11 text-sm font-semibold text-dim hover:underline disabled:opacity-50"
          >
            Forgot password
          </button>
        )}
      </div>
    </form>
  );
}
