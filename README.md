# Travel Book

A free trip planner and memory book. Pick a month and a vibe and it suggests a trip to one of the
**New 7 Wonders** (or somewhere off the beaten path), lays the stops out on a map, and prices it
with real ticket fares and live exchange rates. Keeps a scrapbook of everywhere you've been, with
your photos.

- **Discover:** an interactive 3D globe of the bucket list and where you've been, *Where to go in [month]*, a weekend-getaway rail, and hidden gems
- **Weekends:** 17 Fri–Sun escapes from Phoenix: 11 hidden-gem drives (Bisbee, Jerome, Joshua Tree, Rocky Point…) and 6 short nonstop flights (Santa Fe, Durango, Catalina, Big Sur, Todos Santos, Tequila). Live forecast for this weekend, a "best bet" pick, moon phase for dark-sky trips, drive/fly and vibe filters, and a map
- **My trips:** turn any plan (or any city on Earth) into a real trip with dates. Each one has:
  - *Days:* an editable plan with times, notes, a map, directions, a 16-day forecast, and well-known sights nearby from Wikipedia
  - *Bookings:* flights, stays, cars, trains and tickets with one-tap copy of confirmation numbers
  - *Money:* budget against actual spending, logged in any currency
  - *To do:* a before-you-go list with due dates (bookings tick themselves off) and a packing list
  - *Guide:* currency converter, local time, plugs, tipping, emergency numbers and a phrasebook you can show or play aloud

  While you're away it opens on today's plan; afterwards it becomes pages in your memory book. Exports to any calendar app
- **Offline:** once you've opened the built site, it works with no signal (not in `npm run dev`)
- **Search:** ⌘K / Ctrl K (or `/`) jumps to any trip, weekend or page
- **Plan:** "Surprise me" trip generator across 40+ trips (2–21 days, shareable links). You get a day-by-day itinerary, a route map, a cost breakdown with real ticket prices, last year's weather, a packing list built from that weather, and pre-filled flight/hotel links (or Google Maps on road trips)
- **Bucket list:** 40 places to see before you die (the New 7 Wonders + 33 more icons), with continent filters and progress tracking. Tick one off and it goes into your memory book
- **Memories:** polaroid scrapbook with photo uploads, notes, ratings, a map, a wishlist of saved trips with a countdown and a monthly savings target, and one-file backup/restore that includes your photos

## Where the numbers come from

| Data | Source | Live? |
|---|---|---|
| Wonder entry tickets | Researched Oct 2026; every price links to its source in the app | Static, re-check before buying |
| Exchange rates | [open.er-api.com](https://www.exchangerate-api.com/docs/free) | ✅ live |
| Weather | [Open-Meteo](https://open-meteo.com) archive: real observations for that month last year | ✅ live |
| Photos & descriptions | Wikipedia API | ✅ live |
| City search | Open-Meteo geocoding | ✅ live |
| Sights nearby | Wikipedia articles within 15 km, most-linked first, filtered to places people visit | ✅ live |
| Maps | [OpenStreetMap](https://www.openstreetmap.org) tiles, fair-use for personal sites | ✅ live |
| Emergency numbers | Wikipedia's list, checked Dec 2026 (`lib/countries.ts`) | Static, re-check before you go |
| This weekend's forecast | [Open-Meteo](https://open-meteo.com) forecast, one batched request for every weekend spot | ✅ live |
| Weekend fares from PHX | Researched nonstop round trips (Oct 2026), each linked to its source | Static |
| Gas | AAA Arizona average ($4.75/gal, Oct 2026) at 27 mpg, split between two people; real road miles from Phoenix | Static |
| Other flights | Distance-based estimate. The app links to Google Flights for real fares | Estimate |
| Stay / food / transport | Per-day averages from traveler budget guides | Estimate |

None of these need API keys and nothing costs money. All your data stays on your device
(settings, notes and trips in `localStorage`, photos in IndexedDB) unless you switch on sync.

## Sync between devices

Optional, and free on Firebase's Spark plan (1 GB stored, no card needed). Your data goes into
a Firebase project that you own. To set it up once:

1. At [console.firebase.google.com](https://console.firebase.google.com), create a project. Analytics isn't needed.
2. **Authentication → Get started → Email/Password → Enable.**
3. **Firestore Database → Create database**, in *production mode*, in a location near you.
4. In Firestore's **Rules** tab, replace everything with [`firestore.rules`](firestore.rules) and **Publish**.
   This is what stops anyone else reading your book.
5. **Project settings → Your apps → Web (`</>`)**, register an app, and copy the `firebaseConfig` values into
   `PROJECT` in `lib/sync/config.ts`. These values aren't secret, so they're fine to commit.

A cloud button then appears in the top bar. Create an account on one device and sign in with it on the other.
Edits made on two devices at once, or offline, are merged (`lib/sync/merge.ts`; `npm test` covers the rules).

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # static site in ./out
```

## Deploy for free

**Vercel (recommended):** go to [vercel.com/new](https://vercel.com/new), import this repo, and click
Deploy. You don't need to change any settings, environment variables or base path. The free Hobby
plan covers it: the app is a static site with no server code, so there are no function or database
costs. Every push to `main` redeploys.

**GitHub Pages:** in **Settings → Pages**, set *Source* to **GitHub Actions**. The included
workflow deploys to `https://<you>.github.io/<repo-name>/`.

On your phone, open the site and use *Share → Add to Home Screen* to get an app icon.

## Photos

Headline places use hand-picked, freely licensed photos from Wikimedia Commons (`photo` in
`lib/data.ts`). Every other place uses the lead image of its Wikipedia article. If a Commons file
ever disappears, the app falls back to the Wikipedia image automatically. Your own photos go in
the Memory Book. They're resized on-device and stored in your browser.

## Adding destinations

Everything lives in `lib/data.ts`. Add a `Destination` with its places (`wiki` is the English
Wikipedia page title used for photos), daily costs, and best months.

## Stack

Next.js 15 (static export) · React 19 · Tailwind CSS v4 · Motion · cobe (WebGL globe) · Leaflet + OpenStreetMap tiles · lucide icons
