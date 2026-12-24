// npm test — confirmation emails in the layouts airlines, hotels and others really use.
import assert from "node:assert/strict";
import test from "node:test";
import { findDates, findTimes, readConfirmation } from "./import.ts";

const trip = { start: "2027-04-10", end: "2027-04-16", currency: "USD", tripCurrency: "JPY" };
const read = (t, h = trip) => readConfirmation(t, h);
const has = (got, want) => { for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${k}: got ${JSON.stringify(got[k])}, wanted ${JSON.stringify(v)}\n${JSON.stringify(got)}`); };

test("dates and times in many styles", () => {
  const d = (s) => findDates(s, "2027-04-10").map((x) => x.value);
  for (const s of ["Sat, Apr 10, 2027", "April 10th, 2027", "10 April 2027", "2027-04-10", "04/10/2027", "10.04.2027", "10APR27", "Sat, Apr 10", "10 Apr", "2027年4月10日"]) assert.deepEqual(d(s), ["2027-04-10"], s);
  assert.deepEqual(d("20/04/2027"), ["2027-04-20"]);
  assert.deepEqual(findDates("Dec 30 and Jan 2", "2027-12-30").map((x) => x.value), ["2027-12-30", "2028-01-02"]);
  assert.deepEqual(d("maybe 5 or 12 of us, room 2027"), []);
  const t = (s) => findTimes(s).map((x) => x.value);
  assert.deepEqual(t("7:05 AM to 11:20am, 3 PM, 19:30, noon, 12:15 AM, 7:05a"), ["07:05", "11:20", "15:00", "19:30", "12:00", "00:15", "07:05"]);
});

test("airline: number first, two legs, landing next day", () => {
  const r = read(`Your trip confirmation - QWMRTP
Thank you for choosing American Airlines
Issued: Dec 24, 2026
Confirmation code: QWMRTP
Saturday, April 10, 2027
AA 2475
PHX 7:05 AM
Phoenix
DFW 11:20 AM
Dallas/Fort Worth
Seat: 14A  Boarding: 6:30 AM
AA 175
DFW 12:45 PM
NRT 4:10 PM +1
Tokyo Narita
Fare: $812.00
Taxes: $164.35
Total cost: $976.35`);
  assert.equal(r.length, 2);
  has(r[0], { type: "flight", title: "AA 2475 PHX → DFW", date: "2027-04-10", time: "07:05", endTime: "11:20", ref: "QWMRTP", amount: 976.35, currency: "USD" });
  has(r[1], { title: "AA 175 DFW → NRT", date: "2027-04-10", time: "12:45", endTime: "16:10", endDate: "2027-04-11", ref: "QWMRTP", amount: undefined });
});
test("airline: times above the flight number, no year", () => {
  const r = read(`Reservation confirmed
Record locator: HKZ4TN
Sat, Apr 10
6:00 AM PHX Phoenix, AZ
8:52 AM SEA Seattle, WA
Alaska Airlines 1130
Fri, Apr 16
5:40 PM SEA Seattle, WA
8:49 PM PHX Phoenix, AZ
Alaska Airlines 612`);
  has(r[0], { title: "AS 1130 PHX → SEA", date: "2027-04-10", time: "06:00", endTime: "08:52", ref: "HKZ4TN" });
  has(r[1], { title: "AS 612 SEA → PHX", date: "2027-04-16", time: "17:40", endTime: "20:49" });
});
test("airline: Southwest style, airline named once", () => {
  const r = read(`Southwest Airlines
You're all set for your trip!
Confirmation # 4ZK9PQ
Saturday, 04/10/2027
FLIGHT # 1234
DEPARTS 07:05AM Phoenix (PHX)
ARRIVES 08:25AM Las Vegas (LAS)
Payment
Total Charged $138.96`);
  assert.equal(r.length, 1);
  has(r[0], { title: "WN 1234 PHX → LAS", date: "2027-04-10", time: "07:05", endTime: "08:25", ref: "4ZK9PQ", amount: 138.96 });
});
test("same flight in a summary and again in the details counts once", () => {
  const r = read(`Booking reference: ABC123
DL 295 to Tokyo
Flight details
Sat 10 Apr 2027
DL 295 LAX 11:15 HND 15:35 +1`);
  assert.equal(r.length, 1);
  has(r[0], { title: "DL 295 LAX → HND", time: "11:15", endTime: "15:35", endDate: "2027-04-11", ref: "ABC123" });
});

test("hotel: Booking.com style, two columns, foreign money", () => {
  has(read(`Your booking in Kyoto is confirmed
Confirmation number: 4182736450
PIN code: 1234
Hotel Kanra Kyoto
Check-in Saturday, April 10, 2027 (3:00 PM - 11:00 PM)
Check-out Friday, April 16, 2027 (until 11:00 AM)
Your reservation 6 nights, 1 room
Location 190 Kitamachi, Shimogyo-ku, Kyoto, 600-8176, Japan
Price ¥ 90,000
City tax ¥ 1,200
Total price ¥ 91,200`)[0], { type: "stay", title: "Hotel Kanra Kyoto", date: "2027-04-10", time: "15:00", endDate: "2027-04-16", endTime: "11:00", ref: "4182736450", amount: 91200, currency: "JPY", where: "190 Kitamachi, Shimogyo-ku, Kyoto, 600-8176, Japan" });
});
test("hotel: labels first, then both dates; nightly rate isn't the total", () => {
  has(read(`Your stay at The Westin Miyako Kyoto is confirmed.
Confirmation Number: 88214563
Check-in    Check-out
Sat, Apr 10  Mon, Apr 12
$210.00 per night
Subtotal $420.00
Total $488.40 USD`)[0], { type: "stay", title: "The Westin Miyako Kyoto", date: "2027-04-10", endDate: "2027-04-12", ref: "88214563", amount: 488.4, currency: "USD" });
});
test("Airbnb style", () => {
  has(read(`Your reservation is confirmed
You're going to Kyoto!
Quiet machiya villa near Gion
Entire home hosted by Yuki
Check-in
Saturday, Apr 10
3:00 PM
Checkout
Friday, Apr 16
10:00 AM
Confirmation code
HMXYZ12345
Amount paid (USD)
$642.18`)[0], { type: "stay", title: "Quiet machiya villa near Gion", date: "2027-04-10", time: "15:00", endDate: "2027-04-16", endTime: "10:00", ref: "HMXYZ12345", amount: 642.18 });
});
test("rental car", () => {
  has(read(`Hertz Reservation Confirmed
Your Confirmation Number is: K1234567890
Pickup Time: Sat, Apr 10, 2027 at 02:00 PM
Pickup Location: 3400 E Sky Harbor Blvd, Phoenix, AZ
Return Time: Mon, Apr 12, 2027 at 10:00 AM
Vehicle: Toyota RAV4 or similar
Approximate Total: 214.55 USD`)[0], { type: "car", title: "Hertz", date: "2027-04-10", time: "14:00", endDate: "2027-04-12", endTime: "10:00", ref: "K1234567890", amount: 214.55 });
});
test("restaurant, tour and train", () => {
  has(read(`OpenTable
Your reservation at Pontocho Robin is confirmed
Table for 2 on Sunday, April 11, 2027 at 7:30 PM
Confirmation #: 201938
Address: 137-4 Wakamatsucho, Nakagyo Ward, Kyoto`)[0], { type: "food", title: "Pontocho Robin", date: "2027-04-11", time: "19:30", ref: "201938" });
  has(read(`Booking confirmed: Fushimi Inari Hidden Hiking Tour
Booked on December 24, 2026
Booking reference: GYG8LQ2M4K7
Date: April 12, 2027, 9:00 AM
2 Adults
Total price: €78,50`)[0], { type: "activity", title: "Fushimi Inari Hidden Hiking Tour", date: "2027-04-12", time: "09:00", ref: "GYG8LQ2M4K7", amount: 78.5, currency: "EUR" });
  has(read(`Eurostar booking confirmation
Booking reference: RTYUIO
London St Pancras to Paris Nord
Sat 10 Apr 2027
Train 9014 departs 10:24 arrives 13:47
Total paid £102.00`)[0], { type: "train", title: "Eurostar London St Pancras to Paris Nord", date: "2027-04-10", time: "10:24", endTime: "13:47", ref: "RTYUIO", amount: 102, currency: "GBP" });
});
test("junk finds nothing rather than something wrong", () => {
  assert.deepEqual(read("hey are you free this weekend? lmk"), []);
  assert.deepEqual(read(""), []);
});

// These were written after the reader, to check it on layouts it wasn't built around.
const MORE = {
united:`eTicket Itinerary and Receipt for Confirmation B7KQ2X
Issue Date: December 20, 2026
Traveler Details
NADAIN/CARTER
Flight 1 of 2 UA1549 Class: United Economy (K)
Sat, Apr 10, 2027
06:15 AM
Phoenix, AZ, US (PHX)
Sat, Apr 10, 2027
11:52 AM
Chicago, IL, US (ORD)
Flight 2 of 2 UA973 Class: United Economy (K)
Sat, Apr 10, 2027
06:05 PM
Chicago, IL, US (ORD)
Sun, Apr 11, 2027
09:10 AM
Barcelona, ES (BCN)
Total Per Passenger: 742.10 USD
Total: 1484.20 USD`,
delta:`Your Flight Is Confirmed
Flight Confirmation #: GH7T2K | Ticket #: 0062341234567
Sat, 10APR DEPART ARRIVE
DELTA 1187 PHOENIX 7:15AM ATLANTA 1:55PM
Main Cabin (V)
DELTA 82 ATLANTA 5:30PM PARIS-CDG 8:05AM **SUN 11APR
Ticket Amount $890.40`,
marriott:`Reservation Confirmation: #92374651 for Saturday, April 10, 2027
AC Hotel Barcelona Forum
Passeig del Taulat 278, Barcelona, 08019 Spain
Check-In: Saturday, April 10, 2027 03:00 PM
Check-Out: Wednesday, April 14, 2027 12:00 PM
Number of rooms 1 Room
SUMMARY OF CHARGES
4 nights at 189.00 EUR per night per room
Estimated government taxes and fees 23.10 EUR
Total for stay (for all rooms) 779.10 EUR`,
vueling:`Hola Carter,
Tu reserva está confirmada. Booking code: X4PL9M
VY1008 Barcelona (BCN) - Madrid (MAD)
Wednesday 14/04/2027
Departure 18:20 Arrival 19:45
TOTAL 58,99 EUR`,
sagrada:`Thank you for your purchase
Sagrada Família: Basic entry with audio guide
Date: 12/04/2027 Time: 16:15
Order number: SF-20938475
2 x Adult 26,00€
Total 52,00€`,
amtrak:`Amtrak: eTicket and Receipt for Your 04/12/2027 Trip
RESERVATION NUMBER - 4F21B8
Train 2163 NEW YORK (Penn Station), NY - WASHINGTON, DC
Depart 10:00 AM, Monday, April 12, 2027
Arrive 12:56 PM
Total $129.00`,
resy:`You're all set at Bar Cañete
Party of 2
Tue, Apr 13 at 8:45 PM
Carrer de la Unió, 17, Barcelona`,
hostel:`Hostelworld Booking Confirmation
Reference Number 38112-441290931
Generator Barcelona
Arriving: Sat 10 Apr 2027
Nights: 3
Total cost: €96.00
Deposit paid: €14.40
Balance due: €81.60`,
sixt:`Your Sixt booking 9982341177 is confirmed
Pick-up
Barcelona Airport T1
14.04.2027 | 10:30
Return
Madrid Airport
16.04.2027 | 12:00
Total price EUR 168.23`};
test("layouts it wasn't built around", () => {
  const spain = { ...trip, tripCurrency: "EUR" };
  const r = Object.fromEntries(Object.entries(MORE).map(([k, v]) => [k, read(v, spain)]));
  has(r.united[0], { title: "UA 1549 PHX → ORD", time: "06:15", endTime: "11:52", ref: "B7KQ2X", amount: 1484.2 });
  has(r.united[1], { title: "UA 973 ORD → BCN", time: "18:05", endDate: "2027-04-11", endTime: "09:10" });
  has(r.delta[0], { date: "2027-04-10", time: "07:15", ref: "GH7T2K", amount: 890.4 });
  has(r.delta[1], { time: "17:30", endDate: "2027-04-11", endTime: "08:05" });
  has(r.marriott[0], { type: "stay", title: "AC Hotel Barcelona Forum", ref: "92374651", endDate: "2027-04-14", amount: 779.1, currency: "EUR" });
  has(r.vueling[0], { title: "VY 1008 BCN → MAD", date: "2027-04-14", time: "18:20", ref: "X4PL9M", amount: 58.99 });
  has(r.sagrada[0], { type: "activity", date: "2027-04-12", time: "16:15", ref: "SF-20938475", amount: 52 });
  has(r.amtrak[0], { type: "train", title: "Amtrak train 2163", date: "2027-04-12", time: "10:00", ref: "4F21B8", amount: 129 });
  has(r.resy[0], { type: "food", title: "Bar Cañete", date: "2027-04-13", time: "20:45" });
  has(r.hostel[0], { type: "stay", title: "Generator Barcelona", date: "2027-04-10", endDate: "2027-04-13", amount: 96, currency: "EUR" });
  has(r.sixt[0], { type: "car", title: "Sixt", date: "2027-04-14", time: "10:30", endDate: "2027-04-16", ref: "9982341177", amount: 168.23 });
});
