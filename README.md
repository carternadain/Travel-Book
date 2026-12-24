# Travel Book

A free trip planner and memory book. Pick a month and a vibe and it suggests a trip to one of the
**New 7 Wonders** (or somewhere off the beaten path), lays the stops out on a map, and prices it
with real ticket fares and live exchange rates. Keeps a scrapbook of everywhere you've been, with
your photos.

- **Discover:** an interactive 3D globe of the bucket list and where you've been, *Where to go in [month]*, a weekend-getaway rail, and hidden gems
- **Weekends:** 17 Fri–Sun escapes from Phoenix: 11 hidden-gem drives (Bisbee, Jerome, Joshua Tree, Rocky Point…) and 6 short nonstop flights (Santa Fe, Durango, Catalina, Big Sur, Todos Santos, Tequila). Live forecast for this weekend, a "best bet" pick, moon phase for dark-sky trips, drive/fly and vibe filters, and a map
- **My trips:** turn any plan (or any city on Earth) into a real trip with dates. Each one has:
  - *Days:* an editable plan with times, notes, a map, directions, a 16-day forecast, and well-known sights nearby from Wikipedia
  - *Bookings:* flights, stays, cars, trains and tickets with one-tap copy of confirmation numbers. Paste a confirmation email and it fills in the dates, times, number and price for you to check (`lib/import.ts`, pattern matching on your device)
  - *Money:* budget against actual spending, logged in any currency. Add the people you're with to split costs evenly and see who owes whom
  - *To do:* a before-you-go list with due dates (bookings tick themselves off) and a packing list
  - *Guide:* currency converter, local time, plugs, tipping, emergency numbers and a phrasebook you can show or play aloud

  While you're away it opens on today's plan; afterwards it becomes pages in your memory book. Exports to any calendar app
- **Memory book:** add a whole camera roll at once and it's sorted into places by when and where each photo was taken (`lib/exif.ts`, `lib/sortPhotos.ts`). iPhone HEIC photos are converted in the browser with [heic-to](https://github.com/hoppergee/heic-to) (LGPL-3.0). A world map fills in as you go, a slideshow plays the book in order, and a poster can be saved or sent. Photos stay on your devices; only a position rounded to about 1 km goes to OpenStreetMap to look up a place's name
- **Share a trip:** a link opens a read-only plan that friends can save as their own. The trip is packed into the link itself, so nothing is stored online; confirmation numbers, prices and spending are never included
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
(settings, notes and trips in `localStorage`, photos in IndexedDB) unless you sync it with another of your own.

## Sync between devices

**Pairing (works out of the box).** Tap the cloud in the top bar, choose *Start on this device*, and scan the
QR code with your other device (or type the 12-letter code). No account and no database: the two talk
directly to each other over WebRTC, encrypted with a key made from the code. They sync **while the app is open on
both at the same time**. Edits made apart are merged next time (`lib/sync/merge.ts`; `npm test` covers the rules).
The free [PeerJS](https://peerjs.com) service introduces the devices but can't read what they send.

**With an account (optional).** To sync without having both open, your data has to wait somewhere online. The app
supports a Firebase project that you own, free on the Spark plan (1 GB stored, no card needed). Set up once:

1. At [console.firebase.google.com](https://console.firebase.google.com), create a project. Analytics isn't needed.
2. **Authentication → Get started → Email/Password → Enable.**
3. **Firestore Database → Create database**, in *production mode*, in a location near you.
4. In Firestore's **Rules** tab, replace everything with [`firestore.rules`](firestore.rules) and **Publish**.
   This is what stops anyone else reading your book.
5. **Project settings → Your apps → Web (`</>`)**, register an app, and copy the `firebaseConfig` values into
   `PROJECT` in `lib/sync/config.ts`. These values aren't secret, so they're fine to commit.

The cloud button then offers sign-in instead of pairing.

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
