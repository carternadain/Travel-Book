"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Car, Clock, Coins, ExternalLink, Phone, Plug, Volume2 } from "lucide-react";
import { COUNTRIES, emergencyFor, stateDeptURL } from "@/lib/countries";
import { cash } from "@/lib/format";
import type { Journey } from "@/lib/journey";
import { fromUSD, toUSD, useRates } from "@/lib/live";
import { selectSettings, useStore } from "@/lib/store";
import { inputClass, Sheet } from "../Sheet";
import { HOME_COUNTRY } from "./Prep";

export function Guide({ j }: { j: Journey }) {
  const c = COUNTRIES[j.countryCode];
  const sos = emergencyFor(j.countryCode);
  const [big, setBig] = useState<number | null>(null);
  const canSpeak = useVoice(c?.voice);
  const adapter = c && !/\b[AB]\b/.test(c.plugs);

  const speak = (text: string) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = c!.voice!;
    u.rate = 0.85;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:items-start">
      <div className="space-y-6">
        <Converter currency={j.currency} />

        <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
          <h2 className="font-display text-2xl">Good to know</h2>
          <dl className="mt-2 divide-y divide-edge">
            {j.tz && <LocalTime tz={j.tz} name={j.base.name} />}
            {c && (
              <>
                <Fact Icon={Plug} label="Plugs">
                  {adapter ? `Bring an adapter (type ${c.plugs})` : `Your US plugs fit (type ${c.plugs})`}
                  {c.volts > 130 && ` · ${c.volts} V, so check that hair dryers are dual-voltage`}
                </Fact>
                <Fact Icon={Coins} label="Tipping">{c.tip}</Fact>
                <Fact Icon={Car} label="Driving">{c.left ? "On the left" : "On the right"}</Fact>
              </>
            )}
          </dl>
          {j.countryCode !== HOME_COUNTRY && (
            <a
              href={stateDeptURL(j.countryCode, j.country)}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline"
            >
              Entry rules and safety advice for US travellers <ExternalLink size={13} aria-hidden />
            </a>
          )}
        </section>

        <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
          <h2 className="font-display text-2xl">Emergency numbers</h2>
          {sos ? (
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {(
                [
                  ["Police", sos.police],
                  ["Ambulance", sos.ambulance],
                  ["Fire", sos.fire],
                ] as const
              ).map(([label, n]) => (
                <li key={label}>
                  <a href={`tel:${n}`} aria-label={`Call ${label.toLowerCase()}, ${n}`} className="flex min-h-20 flex-col items-center justify-center rounded-2xl bg-panel2 hover:bg-edge">
                    <span className="font-display text-2xl tabular-nums">{n}</span>
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-dim">
                      <Phone size={11} aria-hidden /> {label}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <a
              href="https://en.wikipedia.org/wiki/List_of_emergency_telephone_numbers"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline"
            >
              Look up the numbers for {j.country} before you go <ExternalLink size={13} aria-hidden />
            </a>
          )}
        </section>
      </div>

      <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
        <h2 className="font-display text-2xl">{c?.phrases ? `A little ${c.lang.split(" (")[0].split(" &")[0]}` : "Language"}</h2>
        {c?.phrases ? (
          <>
            <p className="mt-1 text-sm text-dim">Tap a phrase to show it full screen.</p>
            <ul className="mt-2 divide-y divide-edge">
              {c.phrases.map((p, i) => (
                <li key={p.en} className="flex items-center gap-2">
                  <button type="button" onClick={() => setBig(i)} className="min-h-16 min-w-0 flex-1 py-2 text-left hover:text-accent-ink">
                    <span className="block text-xs text-dim">{p.en}</span>
                    <span lang={c.voice} dir="auto" className="block text-lg font-semibold">
                      {p.say}
                    </span>
                    {p.roman && <span className="block text-[13px] text-dim">{p.roman}</span>}
                  </button>
                  {canSpeak && (
                    <button type="button" onClick={() => speak(p.say)} aria-label={`Hear “${p.en}”`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-panel2 text-dim hover:text-txt">
                      <Volume2 size={17} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-sm text-dim">
            {c ? `${c.lang}. You're set.` : `No phrasebook for ${j.country} yet.`}
          </p>
        )}
        {!(c && !c.phrases) && (
          <a
            href="https://translate.google.com/"
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline"
          >
            Translate anything else <ExternalLink size={13} aria-hidden />
          </a>
        )}
      </section>

      <Sheet open={big !== null} title={big !== null ? (c?.phrases?.[big].en ?? "") : ""} onClose={() => setBig(null)}>
        {big !== null && c?.phrases && (
          <div className="grid min-h-[40dvh] place-items-center text-center">
            <div>
              <p lang={c.voice} dir="auto" className="text-[clamp(40px,12vw,72px)] font-bold leading-tight">
                {c.phrases[big].say}
              </p>
              {c.phrases[big].roman && <p className="mt-4 text-xl text-dim">{c.phrases[big].roman}</p>}
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function Fact({ Icon, label, children }: { Icon: typeof Clock; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3">
      <Icon size={17} className="mt-0.5 shrink-0 text-ai" aria-hidden />
      <dt className="w-20 shrink-0 text-sm text-dim">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm font-medium text-txt">{children}</dd>
    </div>
  );
}

/** Minutes a zone is ahead of UTC at a moment. */
function offset(tz: string | undefined, at: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })
      .formatToParts(at)
      .map((x) => [x.type, +x.value]),
  );
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at.getTime()) / 60000);
}

function LocalTime({ tz, name }: { tz: string; name: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  const diff = (offset(tz, now) - offset(undefined, now)) / 60;
  const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" }).format(now);
  return (
    <Fact Icon={Clock} label="Local time">
      <span className="tabular-nums">{time}</span> in {name}
      {diff === 0 ? ", same as you" : `, ${Math.abs(diff)} hour${Math.abs(diff) === 1 ? "" : "s"} ${diff > 0 ? "ahead of" : "behind"} you`}
    </Fact>
  );
}

function Converter({ currency }: { currency: string }) {
  const settings = useStore(selectSettings);
  const rates = useRates();
  // Going somewhere that uses your own money? Offer another common one instead.
  const mine = settings.currency !== currency ? settings.currency : currency === "USD" ? "EUR" : "USD";
  const [v, setV] = useState({ amount: "", side: "there" as "there" | "mine" });
  const other = (n: number, from: string, to: string) => fromUSD(toUSD(n, from, rates), to, rates);
  const n = Number(v.amount);
  const round = (x: number) => String(x >= 100 ? Math.round(x) : Math.round(x * 100) / 100);
  const there = v.side === "there" ? v.amount : n > 0 ? round(other(n, mine, currency)) : "";
  const home = v.side === "mine" ? v.amount : n > 0 ? round(other(n, currency, mine)) : "";
  const known = !rates || currency in rates.rates;
  // Handy sizes: whatever about $1, $5, $20 and $50 comes to, rounded to a clean number.
  const quick = [1, 5, 20, 50].map((usd) => {
    const raw = fromUSD(usd, currency, rates);
    const mag = 10 ** Math.floor(Math.log10(raw));
    return Math.max(1, Math.round(raw / mag)) * mag;
  });

  return (
    <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
      <h2 className="font-display text-2xl">What&apos;s that in {mine}?</h2>
      {known ? (
        <>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
            {(["there", "mine"] as const).map((side) => (
              <label key={side} className={side === "mine" ? "order-3" : ""}>
                <span className="mb-1.5 block text-xs font-semibold text-dim">{side === "there" ? currency : mine}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={side === "there" ? there : home}
                  onChange={(e) => setV({ amount: e.target.value, side })}
                  className={`${inputClass} !min-h-14 !text-2xl font-semibold tabular-nums`}
                />
              </label>
            ))}
            <ArrowLeftRight size={18} className="order-2 mb-[19px] text-faint" aria-hidden />
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-sm tabular-nums">
            {quick.map((q) => (
              <li key={q} className="text-dim">
                {cash(q, currency)} <span className="font-semibold text-txt">≈ {cash(Number(round(other(q, currency, mine))), mine)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-dim">{rates && !rates.live ? "Approximate rates: you're offline." : "Market rate. Cards and exchange desks charge a little more."}</p>
        </>
      ) : (
        <p className="mt-2 text-sm text-dim">No exchange rate available for {currency}.</p>
      )}
    </section>
  );
}

/** True once this device has a voice for the language. */
function useVoice(tag: string | undefined) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!tag || !("speechSynthesis" in window)) return;
    const lang = tag.slice(0, 2);
    const check = () => setOk(speechSynthesis.getVoices().some((v) => v.lang.replace("_", "-").startsWith(lang)));
    check();
    speechSynthesis.addEventListener("voiceschanged", check);
    return () => speechSynthesis.removeEventListener("voiceschanged", check);
  }, [tag]);
  return ok;
}
