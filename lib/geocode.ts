// Turns a photo's location into a place name with OpenStreetMap's free lookup.
// Only a rounded position is sent (about 1 km), one request a second as they ask.

import { DESTINATIONS } from "./data";
import { km } from "./sortPhotos";

export type Named = { title: string; country: string; countryCode: string; found: boolean };
let ready = 0;

export async function placeName(lat: number, lng: number): Promise<Named> {
  const wait = ready - Date.now();
  ready = Math.max(Date.now(), ready) + 1100;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=${lat.toFixed(2)}&lon=${lng.toFixed(2)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const a = (await res.json()).address;
    const title = a.city ?? a.town ?? a.village ?? a.municipality ?? a.county ?? a.state ?? a.province ?? a.country;
    if (title && /^[a-z]{2}$/.test(a.country_code)) return { title, country: a.country ?? "", countryCode: a.country_code.toUpperCase(), found: true };
  } catch {
    /* offline, or somewhere at sea */
  }
  const d = [...DESTINATIONS].sort((a, b) => km(a.base, { lat, lng }) - km(b.base, { lat, lng }))[0];
  if (km(d.base, { lat, lng }) < 60) return { title: d.base.name, country: d.country, countryCode: d.countryCode, found: true };
  return { title: "", country: "", countryCode: "", found: false };
}
