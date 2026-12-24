import type { Interest } from "./data";

export type PackItem = { id: string; label: string; why?: string };

export type PackInput = {
  id?: string; // built-in destination id
  country: string;
  countryCode: string;
  currency: string;
  drive?: boolean;
  stops: { name: string; tags: Interest[] }[];
};

const HIGH_ALTITUDE = new Set(["cusco", "uyuni", "swiss-alps"]);
const MODEST_DRESS = /\b(temple|hagia|taj|angkor|fushimi|sagrada|wat|mosque|church|chapelle|monastery|stupa|pagoda)\b/i;
const WATER = /beach|reef|bay|lagoon|pool|falls|cenote|island|coast|sound|lake/i;

/** What to bring, from where you're going, what you'll do and the usual weather. */
export function packingFor(dest: PackInput, climate: { high: number; low: number; rainDays: number } | null | undefined): PackItem[] {
  const items: PackItem[] = [];
  const add = (id: string, label: string, why?: string) => items.push({ id, label, why });
  const tags = new Set(dest.stops.flatMap((p) => p.tags));
  const names = dest.stops.map((p) => p.name).join(" ");
  const domestic = dest.countryCode === "US";

  if (!domestic) add("passport", "Passport (6+ months validity)", "Most countries require it");
  if (!["US", "CA", "MX", "JP"].includes(dest.countryCode)) add("adapter", "Universal plug adapter", `${dest.country} uses different outlets`);
  add("shoes", "Broken-in walking shoes");
  add("charger", "Phone, charger & power bank");
  if (!domestic) add("card", "No-foreign-fee card + a little cash", `${dest.currency} for small vendors`);

  if (climate) {
    if (climate.high >= 27) {
      add("sun", "Sunscreen, sunglasses & a hat", `Highs around ${Math.round((climate.high * 9) / 5 + 32)}°F`);
      add("light", "Light, breathable clothes");
    }
    if (climate.low <= 8) add("warm", "Warm layer or puffer jacket", `Lows around ${Math.round((climate.low * 9) / 5 + 32)}°F`);
    if (climate.low <= 0) add("winter", "Beanie & gloves", "Below freezing at night");
    if (climate.rainDays >= 6) add("rain", "Packable rain jacket", `${climate.rainDays} rainy days last year`);
  }
  if (tags.has("adventure") || tags.has("nature")) {
    add("daypack", "Daypack & refillable water bottle");
    add("hiking", "Trail shoes or hiking boots", "There are hikes on this trip");
  }
  if (WATER.test(names)) add("swim", "Swimsuit & quick-dry towel", "Water stops on the itinerary");
  if (MODEST_DRESS.test(names)) add("modest", "Something that covers shoulders & knees", "Required at religious sites");
  if (dest.id && HIGH_ALTITUDE.has(dest.id)) add("altitude", "Altitude meds (ask your doctor) & strong sunscreen", "You'll be above 3,000 m");
  if (dest.id === "serengeti") add("safari", "Neutral-colored clothes & binoculars", "Bright colors spook wildlife");
  if (dest.id === "iceland" || dest.id === "skye") add("waterproof", "Waterproof pants", "Sideways rain is normal here");
  if (tags.has("photo")) add("camera", "Camera & a spare memory card");
  if (dest.drive) {
    add("offline", "Offline maps downloaded", "Patchy signal in the parks");
    add("snacks", "Road snacks & a cooler");
  }
  return items;
}
