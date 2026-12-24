// Reads a pasted confirmation email and pulls out the booking. Plain pattern
// matching on this device: nothing is uploaded, and you check it before it's saved.

import type { Booking, BookingType } from "./journey";

export type Draft = Omit<Booking, "id" | "usd">;
export type ImportHints = { start: string; end: string; currency: string; tripCurrency: string };

const MONTH = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const pad = (n: number) => String(n).padStart(2, "0");

type Found<T> = { at: number; end: number; value: T };

// ---------- Dates ----------

function makeDate(y: number | undefined, m: number, d: number, hint: string): string | null {
  if (m < 1 || m > 12 || d < 1) return null;
  const year = y === undefined ? undefined : y < 100 ? 2000 + y : y;
  const ok = (yy: number) => new Date(Date.UTC(yy, m - 1, d)).getUTCDate() === d;
  if (year !== undefined) return ok(year) ? `${year}-${pad(m)}-${pad(d)}` : null;
  // No year in the email: take whichever puts it closest to the trip.
  const base = +hint.slice(0, 4);
  const best = [base - 1, base, base + 1]
    .filter(ok)
    .map((yy) => `${yy}-${pad(m)}-${pad(d)}`)
    .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(hint)) - Math.abs(Date.parse(b) - Date.parse(hint)));
  return best[0] ?? null;
}

export function findDates(text: string, hint: string): Found<string>[] {
  const out: Found<string>[] = [];
  const scan = (re: RegExp, read: (m: RegExpExecArray) => string | null) => {
    for (const m of text.matchAll(re)) {
      const value = read(m as RegExpExecArray);
      const at = m.index!;
      const end = at + m[0].length;
      if (value && !out.some((f) => at < f.end && end > f.at)) out.push({ at, end, value });
    }
  };
  const mon = (s: string) => MONTH.indexOf(s.slice(0, 3).toLowerCase()) + 1;
  scan(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, (m) => makeDate(+m[1], +m[2], +m[3], hint));
  scan(/\b(20\d\d)年\s?(\d{1,2})月\s?(\d{1,2})日/g, (m) => makeDate(+m[1], +m[2], +m[3], hint));
  // April 10, 2027 · Apr 10
  scan(new RegExp(`\\b${MON}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|:)(?:,?\\s+(20\\d\\d))?`, "gi"), (m) => makeDate(m[3] ? +m[3] : undefined, mon(m[1]), +m[2], hint));
  // 10 April 2027 · 10APR27 · 10 Apr
  scan(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s-]?(?:of\\s)?${MON}\\b\\.?(?:,?[\\s-]?(20\\d\\d|\\d\\d(?!\\d|:)))?`, "gi"), (m) => makeDate(m[3] ? +m[3] : undefined, mon(m[2]), +m[1], hint));
  scan(new RegExp(`\\b(\\d{2})${MON.replace(/\(\?:[^)]*\)\??/g, "")}(\\d{2})\\b`, "gi"), (m) => makeDate(+m[3], mon(m[2]), +m[1], hint));
  // 04/10/2027 is April 10 in the US and 4 October elsewhere: believe whichever fits the trip.
  const gap = (d: string) => Math.abs(Date.parse(d) - Date.parse(hint));
  scan(/\b(\d{1,2})[/.](\d{1,2})[/.](20\d\d|\d\d)\b/g, (m) => {
    const us = m[0].includes(".") ? null : makeDate(+m[3], +m[1], +m[2], hint);
    const world = makeDate(+m[3], +m[2], +m[1], hint);
    return us && world ? (gap(world) < gap(us) ? world : us) : (us ?? world);
  });
  return out.sort((a, b) => a.at - b.at);
}

// ---------- Times ----------

export function findTimes(text: string): Found<string>[] {
  const out: Found<string>[] = [];
  for (const m of text.matchAll(/\b(\d{1,2})(?::|\.|h)(\d{2})(?::\d\d)?\s?([ap])\.?m?\.?(?![a-z])|\b(\d{1,2})\s?([ap])\.?m\b\.?|\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s?[ap]\.?m)|\b(noon|midnight)\b/gi)) {
    let h: number;
    let min = 0;
    if (m[8]) h = m[8].toLowerCase() === "noon" ? 12 : 0;
    else if (m[6]) [h, min] = [+m[6], +m[7]];
    else {
      const half = (m[3] ?? m[5]).toLowerCase();
      h = +(m[1] ?? m[4]);
      min = +(m[2] ?? 0);
      if (h < 1 || h > 12) continue;
      h = (h % 12) + (half === "p" ? 12 : 0);
    }
    if (h > 23 || min > 59) continue;
    out.push({ at: m.index!, end: m.index! + m[0].length, value: `${pad(h)}:${pad(min)}` });
  }
  return out;
}

// ---------- Confirmation number and price ----------

const REF_LABEL =
  /(?:record locator|confirmation|reservation|booking|itinerary|reference|order|ticket|voucher|PNR|locator)(?:[ \t]+(?:number|code|no\.?|num|id|reference|ref))*(?:[ \t]*\([^)]{0,24}\))?[ \t]*(?:is|[:#.–-])*[ \t]*[:#]?\s{0,4}([A-Za-z0-9][A-Za-z0-9-]{4,22})\b/gi;

function findRef(text: string): string | undefined {
  const scored: { ref: string; score: number }[] = [];
  const re = new RegExp(REF_LABEL);
  for (let m = re.exec(text); m; m = re.exec(text)) {
    re.lastIndex = m.index + 1; // "Reservation Confirmation: #123" has two labels
    const ref = m[1];
    const label = m[0].slice(0, m[0].length - ref.length);
    const digits = /\d/.test(ref);
    const caps = ref === ref.toUpperCase();
    // Six capitals is an airline locator; otherwise a real reference has a digit in it.
    if (!caps || (!digits && ref.length !== 6)) continue;
    if (/^20\d\d(-|$)/.test(ref) || (!/\d/.test(ref) && !/[:#]|\bcode\b|\bnumber\b|\blocator\b|\bpnr\b|\n/i.test(label))) continue;
    let score = /confirmation|locator|pnr/i.test(label) ? 3 : /booking|reservation/i.test(label) ? 2 : /itinerary|reference|order/i.test(label) ? 1 : 0;
    if (/number|code|#|no\b|:/i.test(label)) score += 1;
    scored.push({ ref, score });
  }
  return scored.sort((a, b) => b.score - a.score)[0]?.ref;
}

const SIGN: Record<string, string> = { "€": "EUR", "£": "GBP", "₩": "KRW", "₹": "INR", "₫": "VND", US$: "USD", CA$: "CAD", C$: "CAD", A$: "AUD", AU$: "AUD", NZ$: "NZD", MX$: "MXN", R$: "BRL" };
const CODES = "USD|EUR|GBP|CAD|AUD|NZD|JPY|CNY|KRW|INR|MXN|BRL|PEN|CHF|ISK|TRY|ZAR|MAD|IDR|VND|EGP|JOD|CLP|ARS|BOB|GEL|LAK|THB|SGD|HKD|TWD|AED|SEK|NOK|DKK|PLN|CZK|HUF";
const NUM = "(\\d{1,3}(?:[,.\\s]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)";

function readNumber(s: string) {
  const t = s.replace(/\s/g, "");
  const cents = t.match(/[.,](\d{1,2})$/);
  const whole = (cents ? t.slice(0, -cents[0].length) : t).replace(/[.,]/g, "");
  return Number(whole + (cents ? "." + cents[1] : ""));
}

function findPrice(text: string, hints: ImportHints): { amount: number; currency: string } | undefined {
  const re = new RegExp(`(?:(${CODES})\\s?)?((?:US|CA|C|AU|A|NZ|MX|R)?\\$|[€£¥₩₹₫])\\s?${NUM}(?:\\s?(${CODES})\\b)?|\\b(${CODES})\\s?${NUM}|${NUM}\\s?(${CODES}|€|£|円)(?![a-z])`, "g");
  const found: { amount: number; currency: string; score: number; at: number }[] = [];
  for (const m of text.matchAll(re)) {
    const raw = m[3] ?? m[6] ?? m[7];
    const amount = readNumber(raw);
    if (!amount) continue;
    const mark = m[2];
    const yen = hints.tripCurrency === "CNY" ? "CNY" : "JPY";
    const currency = m[1] ?? m[4] ?? m[5] ?? (m[8] ? (m[8] === "円" ? "JPY" : SIGN[m[8]] ?? m[8]) : mark === "¥" ? yen : SIGN[mark] ?? "USD");
    // The words just before a figure say what it is.
    const line = text.slice(Math.max(0, m.index! - 70), m.index!).split(/\n\s*\n/).pop()!.toLowerCase();
    const near = line.split("\n").slice(-2).join(" ");
    let score = 0;
    if (/\b(grand )?total\b|amount (paid|charged|due)|ticket amount|you paid|total (price|cost|charge|paid)/.test(near)) score += 5;
    else if (/\b(paid|charged|price|cost|fare)\b/.test(near)) score += 2;
    if (/grand total|total (paid|charged|price|cost)|amount (paid|charged)/.test(near)) score += 2;
    if (/sub-?total|per (night|person|day)|tax|fee|deposit|saved?|savings|discount|points|credit|up to|from/.test(near.slice(-34))) score -= 4;
    if (/^\s?(\/|per |x |a )\s?(night|person|day)/i.test(text.slice(m.index! + m[0].length))) score -= 4;
    found.push({ amount, currency, score, at: m.index! });
  }
  const best = found.sort((a, b) => b.score - a.score || b.amount - a.amount)[0];
  return best && best.score > 0 ? { amount: best.amount, currency: best.currency } : undefined;
}

// ---------- What kind of booking ----------

const AIRLINES: Record<string, string> = {
  AA: "American Airlines|American", UA: "United Airlines|United", DL: "Delta Air Lines|Delta", WN: "Southwest Airlines|Southwest", AS: "Alaska Airlines|Alaska",
  B6: "JetBlue Airways|JetBlue", F9: "Frontier Airlines|Frontier", NK: "Spirit Airlines|Spirit", HA: "Hawaiian Airlines|Hawaiian", AC: "Air Canada", WS: "WestJet",
  AM: "Aeromexico|Aeroméxico", Y4: "Volaris", VB: "Viva Aerobus|Viva", BA: "British Airways", VS: "Virgin Atlantic", AF: "Air France", KL: "KLM", LH: "Lufthansa",
  LX: "SWISS|Swiss International", OS: "Austrian Airlines", IB: "Iberia", VY: "Vueling", FR: "Ryanair", U2: "easyJet", AZ: "ITA Airways", TP: "TAP Air Portugal",
  FI: "Icelandair", SK: "SAS|Scandinavian Airlines", TK: "Turkish Airlines", EK: "Emirates", QR: "Qatar Airways", EY: "Etihad Airways|Etihad", RJ: "Royal Jordanian",
  MS: "EgyptAir", AT: "Royal Air Maroc", ET: "Ethiopian Airlines", KQ: "Kenya Airways", SA: "South African Airways", JL: "Japan Airlines|JAL", NH: "All Nippon Airways|ANA",
  KE: "Korean Air", OZ: "Asiana Airlines|Asiana", CX: "Cathay Pacific", SQ: "Singapore Airlines", TG: "Thai Airways", VN: "Vietnam Airlines", VJ: "VietJet Air|Vietjet",
  GA: "Garuda Indonesia", AK: "AirAsia", AI: "Air India", "6E": "IndiGo", CA: "Air China", MU: "China Eastern", CZ: "China Southern", QF: "Qantas", VA: "Virgin Australia",
  JQ: "Jetstar", NZ: "Air New Zealand", LA: "LATAM Airlines|LATAM", AR: "Aerolíneas Argentinas|Aerolineas Argentinas", AV: "Avianca", CM: "Copa Airlines|Copa", G3: "GOL", AD: "Azul",
};
const CARS = /\b(hertz|avis|budget|enterprise|national car|alamo|sixt|europcar|dollar|thrifty|turo|payless)\b/i;
const LODGING = /\b(hotel|inn|resort|hostel|suites?|lodge|motel|ryokan|guest ?house|riad|b&b|airbnb|villa|apartments?|ritz|marriott|hilton|hyatt|westin|sheraton|courtyard|hampton)\b/i;

function kindOf(text: string, flights: number): BookingType {
  const n = (re: RegExp) => (text.match(re) ?? []).length;
  const score: Record<BookingType, number> = {
    flight: flights * 4 + n(/\b(flight|boarding|airlines?|airways|layover|depart(?:s|ure|ing)?|aircraft|e-?ticket)\b/gi),
    stay: n(/\bcheck[- ]?(in|out)\b/gi) * 2 + n(/\b(nights?|guests?|rooms?|stay|host)\b/gi) + (LODGING.test(text) ? 2 : 0),
    car: n(/\b(pick[- ]?up|drop[- ]?off|rental|vehicle|driver|rent a car)\b/gi) * 1.5 + (CARS.test(text) ? 4 : 0),
    train: n(/\b(train|amtrak|eurostar|shinkansen|trenitalia|italo|renfe|sncf|tgv|rail|coach|platform|bus|flixbus|greyhound|ferry)\b/gi) * 2,
    food: n(/\b(opentable|resy|table for|party of|dinner|restaurant|dining|reservation for \d+ (?:people|guests)?)\b/gi) * 2.5,
    activity: n(/\b(tour|tickets?|admission|entry|experience|getyourguide|viator|klook|activity|museum|timed)\b/gi) * 1.5,
    other: 0.5,
  };
  if (flights) score.train = 0;
  // Airlines say "check in online"; that isn't a hotel.
  if (flights) score.stay = 0;
  return (Object.keys(score) as BookingType[]).reduce((a, b) => (score[b] > score[a] ? b : a), "other");
}

// ---------- Flights ----------

const NOT_AIRPORTS = new Set("THE AND FOR YOU ARE NOT ALL NEW VIA PER USD EUR GBP JPY CAD AUD MXN FAQ TSA MON TUE WED THU FRI SAT SUN JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC PDF NON MAX MIN AIR ONE TWO OUR WAY ROW BAG FEE TAX ETA ETD EST PST MST CST GMT UTC APP WEB KTN PNR INC LLC".split(" "));

function parseFlights(text: string, hints: ImportHints): Draft[] {
  type Num = { code: string; no: string };
  const nums: Found<Num>[] = [];
  const add = (at: number, end: number, code: string, no: string) => {
    if (!nums.some((n) => at < n.end && end > n.at)) nums.push({ at, end, value: { code, no: no.replace(/^0+(?=\d)/, "") } });
  };
  // "AA 175", "AA175", "UA0123"
  for (const m of text.matchAll(/\b([A-Z][A-Z0-9]|[0-9][A-Z])[ ]?(\d{1,4})\b(?![:.,/%]\d|\s?(?:[ap]\.?m\b|kg|lbs?|mi\b))/g)) if (AIRLINES[m[1]] && !(m[1] === "AM" && /\d ?$/.test(text.slice(0, m.index!).slice(-3)))) add(m.index!, m.index! + m[0].length, m[1], m[2]);
  // "American Airlines 175", "Delta flight 88"
  for (const [code, names] of Object.entries(AIRLINES))
    for (const m of text.matchAll(new RegExp(`\\b(?:${names})\\b(?:\\s+(?:flight|flt))?\\s*(?:#|no\\.?|number)?\\s*(\\d{1,4})\\b(?![:/.,]\\d)`, "gi"))) add(m.index!, m.index! + m[0].length, code, m[1]);
  // "Flight 1234" with the airline named elsewhere
  const only = Object.entries(AIRLINES).find(([, names]) => new RegExp(`\\b(?:${names})\\b`).test(text))?.[0];
  if (only) for (const m of text.matchAll(/\bflight\s*(?:#|no\.?|number)?\s*:?\s*#?\s*(\d{1,4})\b(?![:/]\d| of \d)/gi)) add(m.index!, m.index! + m[0].length, only, m[1]);
  nums.sort((a, b) => a.at - b.at);

  // The same flight is often printed twice (summary, then details): keep the mention with times beside it.
  const times = findTimes(text).filter((t) => !/(board(?:ing|s)?|doors?|gate closes|check[- ]?in|arrive at the airport|bag drop|duration|layover|by)\D{0,24}$/i.test(text.slice(Math.max(0, t.at - 40), t.at)));
  const dates = findDates(text, hints.start);
  const airports = [...text.matchAll(/\b([A-Z]{3})\b/g)].filter((m) => !NOT_AIRPORTS.has(m[1])).map((m) => ({ at: m.index!, end: m.index! + 3, value: m[1] }));
  const near = (n: Found<Num>) => times.filter((t) => Math.abs(t.at - n.at) < 260).length;
  const legs = [...new Set(nums.map((n) => n.value.code + n.value.no))].map((key) => nums.filter((n) => n.value.code + n.value.no === key).sort((a, b) => near(b) - near(a) || a.at - b.at)[0]).sort((a, b) => a.at - b.at);
  if (!legs.length) return [];

  // Some airlines print the times above the flight number, some below.
  const last = legs[legs.length - 1];
  const above = times.filter((t) => t.at < legs[0].at).length >= 2 && times.filter((t) => t.at > last.at).length < 2;
  const from = (i: number) => (above ? (i ? legs[i - 1].end : 0) : legs[i].at);
  const to = (i: number) => (above ? legs[i].end : (legs[i + 1]?.at ?? text.length));

  return legs.map((leg, i) => {
    const inside = <T,>(l: Found<T>[]) => l.filter((x) => x.at >= from(i) && x.at < to(i));
    const t = inside(times).slice(0, 2);
    let a = inside(airports).slice(0, 2).map((x) => x.value);
    if (a.length < 2) {
      // "PHX to DFW" in the heading just before
      const pair = [...text.slice(i ? legs[i - 1].end : 0, to(i)).matchAll(/\b([A-Z]{3})\b[^A-Z\n]{0,14}(?:to|–|—|-|→|>|✈)[^A-Z\n]{0,14}\b([A-Z]{3})\b/g)].filter((m) => !NOT_AIRPORTS.has(m[1]) && !NOT_AIRPORTS.has(m[2])).pop();
      if (pair) a = [pair[1], pair[2]];
    }
    const dep = t[0];
    // The date that applies is the last one before departure, or the first inside the leg.
    const before = dates.filter((d) => d.at < (dep?.at ?? leg.at));
    const own = inside(dates);
    const day = (own.find((d) => !dep || d.at < dep.at) ? own.filter((d) => !dep || d.at < dep.at).pop() : before[before.length - 1]) ?? own[0] ?? dates[0];
    const date = day?.value ?? hints.start;
    const arr = t[1];
    let endDate: string | undefined;
    if (arr) {
      const landing = own.filter((d) => dep && d.at > dep.at && d.at < arr.end + 60 && d.value > date).pop();
      const plus = text.slice(arr.end, arr.end + 24).match(/^\s*\(?\s*\+\s?(\d)|^[^\n]{0,6}next day/i);
      const shift = landing ? 0 : plus ? +(plus[1] ?? 1) : arr.value < dep.value ? 1 : 0;
      endDate = landing?.value ?? new Date(Date.parse(date + "T00:00:00Z") + shift * 86400000).toISOString().slice(0, 10);
    }
    const [airline] = AIRLINES[leg.value.code].split("|");
    return {
      type: "flight" as const,
      title: `${leg.value.code} ${leg.value.no}${a.length === 2 ? ` ${a[0]} → ${a[1]}` : ` · ${airline}`}`,
      date,
      time: dep?.value,
      endDate,
      endTime: arr?.value,
      note: a.length === 2 ? airline : undefined,
    };
  });
}

// ---------- Everything else ----------

/** First date (and time, if one is close) after any of these labels. */
function after(text: string, label: RegExp, hint: string, limit = 160) {
  for (const m of text.matchAll(label)) {
    const start = m.index! + m[0].length;
    const part = text.slice(start, start + limit);
    const date = findDates(part, hint)[0];
    if (!date) continue;
    const time = findTimes(part).find((t) => t.at < date.end + 45);
    return { date: date.value, time: time?.value };
  }
}

const clean = (s: string) => s.replace(/[*_|]/g, " ").replace(/\s+/g, " ").replace(/^[\s:,.!–-]+|[\s:,.!–-]+$/g, "").trim();
const PLAIN = /^(hi|hello|dear|thank|thanks|your (booking|reservation|order|stay|trip) (is|has|was)|confirmed|booking confirm|reservation confirm|confirmation|view|manage|get directions|address|details|total|check)/i;

function findName(text: string, type: BookingType): string {
  const lines = text.split("\n").map(clean).filter(Boolean);
  const stop = "(?=\\s+(?:is (?:now )?(?:confirmed|booked)|has been|on \\w+,? \\w+ \\d|from \\w+ \\d|for \\d|\\()|[.!,\\n]|\\s+-\\s|$)";
  const label = /^(?:.{0,24}\b(?:reference|number|code|locator|order|ref|id|pin)\b|party of|guests?|adults?|date|time|when|where|price|amount|nights?|booked on|issued?|hostelworld|booking\.com|expedia|opentable|resy)\b/i;
  // Capital or not, but the name itself must start with a capital.
  const any = (words: string) => words.split("|").map((w) => `[${w[0].toUpperCase()}${w[0]}]${w.slice(1)}`).join("|");
  const tries = [
    /^(?:hotel|property|accommodation|restaurant|venue|listing|tour|activity|experience|event)(?: name)?\s*:\s*(.{3,70})$/im,
    new RegExp(`(?:${any("reservation|booking|stay|table|dinner|dining|visit|confirmed|all set")}) (?:at|with) (?:the )?([A-Z\\d][^\\n]{2,70}?)${stop}`, "m"),
    new RegExp(`(?:${any("booking|order|reservation|tickets?|confirmation")})(?: is)?(?: confirmed)?(?: for)?\\s*[:–-]\\s*([A-Z][^\\n]{4,80}?)${stop}`, "m"),
    new RegExp(`(?:${any("tickets?|booked|entry|admission")}) (?:to|for) (?:the )?([A-Z][^\\n]{3,70}?)${stop}`, "m"),
  ];
  for (const re of tries) {
    const hit = text.match(re)?.[1];
    if (hit && !label.test(hit) && !/^\d+ (people|guests|adults)/i.test(hit) && !findDates(hit, "2027-01-01").length) return clean(hit);
  }
  if (type === "car") return text.match(CARS)?.[0].replace(/^./, (c) => c.toUpperCase()) ?? "Rental car";
  if (type === "train") {
    const route = text.match(/\b([A-Z][\p{L} .'’-]{2,28}?)\s*(?:→|–|—|\bto\b)\s*([A-Z][\p{L} .'’-]{2,28})(?=\n|,|$|\s{2}|\s\d)/u);
    const co = text.match(/\b(Amtrak|Eurostar|Shinkansen|Trenitalia|Italo|Renfe|SNCF|FlixBus|Greyhound)\b/i)?.[0];
    if (route) return clean(`${co ? co + " " : ""}${route[1]} to ${route[2]}`);
    const no = text.match(/\btrain\s*(?:#|no\.?|number)?\s*(\d{1,5})\b/i)?.[1];
    if (co) return no ? `${co} train ${no}` : co;
  }
  const usable = lines.filter((l) => l.length < 70 && l.length > 3 && /\p{L}{3}/u.test(l) && !PLAIN.test(l) && !label.test(l) && !/@|https?:|\?$/.test(l) && !/\bconfirm(ed|ation)\b/i.test(l) && !findDates(l, "2027-01-01").length);
  return (type === "stay" && usable.find((l) => LODGING.test(l))) || (usable[0] ?? "");
}

function findAddress(text: string): string | undefined {
  const label = text.match(/^\s*(?:address|location|where|pick-?up location|venue address)\s*:?\s*\n?\s*(.{6,110})$/im)?.[1];
  if (label && /\d|,/.test(label) && !findDates(label, "2027-01-01").length) return clean(label);
  const line = text.split("\n").map(clean).find((l) => l.length < 110 && /\d/.test(l) && (l.match(/,/g) ?? []).length >= 2 && !/[$€£¥@]|\b(20\d\d)\b.*\d:\d\d|guests?|adults?|nights?|^train\b/i.test(l) && !findDates(l, "2027-01-01").length);
  return line;
}

/** Everything that looks like a booking in the text. Empty if nothing does. */
export function readConfirmation(raw: string, hints: ImportHints): Draft[] {
  const text = raw.replace(/\r/g, "").replace(/[\u00a0\u2007\u202f\u2009]/g, " ").replace(/[\u200b-\u200d\ufeff]/g, "").replace(/[ \t]+/g, " ").replace(/\n /g, "\n").slice(0, 60_000);
  const flights = parseFlights(text, hints);
  const type = kindOf(text, flights.length);
  const ref = findRef(text);
  const price = findPrice(text, hints);

  if (type === "flight" && flights.length)
    // The fare covers the whole booking, so it goes on the first flight only.
    return flights.map((f, i) => ({ ...f, ref, ...(i === 0 ? price : {}) }));

  const dates = findDates(text, hints.start);
  if (!dates.length && !ref) return [];
  const base = { type, title: findName(text, type), ref, where: findAddress(text), ...price };
  if (type === "stay" || type === "car") {
    const [a, b] = type === "stay" ? [/check[- ]?in\b|\barriv(?:al|e|ing)\b|\bfrom\b/gi, /check[- ]?out\b|\bdepart(?:ure|ing)?\b|\buntil\b/gi] : [/pick[- ]?up\b/gi, /(?:drop[- ]?off|return)\b/gi];
    let begin = after(text, a, hints.start);
    let finish = after(text, b, hints.start);
    // Two-column emails list both labels, then both dates.
    if (begin && finish && begin.date === finish.date && dates.length > 1) {
      const later = dates.find((d) => d.value > begin!.date);
      if (later) finish = { ...finish, date: later.value };
    }
    begin ??= dates[0] && { date: dates[0].value, time: undefined };
    const nights = text.match(/\b(\d{1,2})[- ]nights?\b|\bnights?\s*:?\s*(\d{1,2})\b/i);
    const end = finish && begin && finish.date >= begin.date ? finish : undefined;
    const endDate = end?.date ?? (begin && nights ? new Date(Date.parse(begin.date + "T00:00:00Z") + +(nights[1] ?? nights[2]) * 86400000).toISOString().slice(0, 10) : undefined);
    return [{ ...base, date: begin?.date ?? hints.start, time: begin?.time, endDate, endTime: end?.time }];
  }
  // Booked-on dates come first in many emails; prefer one with a time next to it, or one inside the trip.
  const times = findTimes(text);
  const by = (d: Found<string>) => times.find((t) => t.at > d.at - 40 && t.at < d.end + 60);
  const best = [...dates].sort((x, y) => Number(y.value >= hints.start && y.value <= hints.end) - Number(x.value >= hints.start && x.value <= hints.end) || Number(!!by(y)) - Number(!!by(x)) || x.at - y.at)[0];
  const time = best ? by(best) : undefined;
  const arrive = type === "train" && time ? times.find((t) => t.at > time.at) : undefined;
  return [{ ...base, date: best?.value ?? hints.start, time: time?.value, endDate: arrive ? best!.value : undefined, endTime: arrive?.value }];
}
