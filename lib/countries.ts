// On-the-ground facts for every country the app plans trips to. Emergency
// numbers were checked against Wikipedia's "List of emergency telephone
// numbers" in December 2026. Phrases use everyday polite forms.

export type Phrase = { en: string; say: string; roman?: string };

export type CountryFacts = {
  police: string;
  ambulance: string;
  fire: string;
  plugs: string; // plug letters
  volts: number;
  left?: boolean; // drives on the left
  tip: string;
  lang: string; // language name
  voice?: string; // BCP-47 tag, for reading phrases aloud
  phrases?: Phrase[];
};

const EN = ["Hello", "Thank you", "Please", "How much is it?", "Where is the bathroom?", "The check, please", "Help!"] as const;
/** "native|romanised" in the order of EN. */
const phrases = (...p: string[]): Phrase[] =>
  p.map((s, i) => {
    const [say, roman] = s.split("|");
    return { en: EN[i], say, roman };
  });

const ES = phrases("Hola", "Gracias", "Por favor", "¿Cuánto cuesta?", "¿Dónde está el baño?", "La cuenta, por favor", "¡Ayuda!");
const FR = phrases("Bonjour", "Merci", "S'il vous plaît", "C'est combien ?", "Où sont les toilettes ?", "L'addition, s'il vous plaît", "Au secours !");
const IT = phrases("Buongiorno", "Grazie", "Per favore", "Quanto costa?", "Dov'è il bagno?", "Il conto, per favore", "Aiuto!");
const AR = phrases("مرحبا|marhaba", "شكرا|shukran", "من فضلك|min fadlak", "بكم هذا؟|bikam hadha?", "أين الحمام؟|ayna al-hammam?", "الحساب من فضلك|al-hisab, min fadlak", "النجدة!|an-najda!");

const all = (n: string) => ({ police: n, ambulance: n, fire: n });

export const COUNTRIES: Record<string, CountryFacts> = {
  US: { ...all("911"), plugs: "A, B", volts: 120, tip: "18–20% at restaurants", lang: "English" },
  CA: { ...all("911"), plugs: "A, B", volts: 120, tip: "15–20% at restaurants", lang: "English & French" },
  MX: { ...all("911"), plugs: "A, B", volts: 127, tip: "10–15% at restaurants", lang: "Spanish", voice: "es-MX", phrases: ES },
  BR: { police: "190", ambulance: "192", fire: "193", plugs: "C, N", volts: 127, tip: "10% is usually added to the bill", lang: "Portuguese", voice: "pt-BR",
    phrases: phrases("Olá", "Obrigado / Obrigada", "Por favor", "Quanto custa?", "Onde fica o banheiro?", "A conta, por favor", "Socorro!") },
  PE: { police: "105", ambulance: "106", fire: "116", plugs: "A, B, C", volts: 220, tip: "10% at sit-down restaurants", lang: "Spanish", voice: "es-PE", phrases: ES },
  AR: { ...all("911"), plugs: "C, I", volts: 220, tip: "10% at restaurants, in cash", lang: "Spanish", voice: "es-AR", phrases: ES },
  CL: { police: "133", ambulance: "131", fire: "132", plugs: "C, L", volts: 220, tip: "10% is suggested on the bill", lang: "Spanish", voice: "es-CL", phrases: ES },
  BO: { police: "110", ambulance: "118", fire: "119", plugs: "A, C", volts: 230, tip: "5–10% for good service", lang: "Spanish", voice: "es-BO", phrases: ES },
  EC: { ...all("911"), plugs: "A, B", volts: 120, tip: "10% is often added; guides expect one", lang: "Spanish", voice: "es-EC", phrases: ES },
  FR: { police: "17", ambulance: "15", fire: "18", plugs: "C, E", volts: 230, tip: "Included; round up if you like", lang: "French", voice: "fr-FR", phrases: FR },
  ES: { ...all("112"), plugs: "C, F", volts: 230, tip: "Not expected; round up", lang: "Spanish", voice: "es-ES", phrases: ES },
  IT: { ...all("112"), plugs: "C, F, L", volts: 230, tip: "Not expected; a coperto may be added", lang: "Italian", voice: "it-IT", phrases: IT },
  GR: { police: "100", ambulance: "166", fire: "199", plugs: "C, F", volts: 230, tip: "5–10%, or round up", lang: "Greek", voice: "el-GR",
    phrases: phrases("Γεια σας|ya sas", "Ευχαριστώ|efharistó", "Παρακαλώ|parakaló", "Πόσο κάνει;|póso káni?", "Πού είναι η τουαλέτα;|pou íne i toualéta?", "Τον λογαριασμό, παρακαλώ|ton logariasmó, parakaló", "Βοήθεια!|voíthia!") },
  CH: { police: "117", ambulance: "144", fire: "118", plugs: "C, J", volts: 230, tip: "Included; round up", lang: "German (also French & Italian)", voice: "de-CH",
    phrases: phrases("Grüezi", "Danke", "Bitte", "Was kostet das?", "Wo ist die Toilette?", "Die Rechnung, bitte", "Hilfe!") },
  IS: { ...all("112"), plugs: "C, F", volts: 230, tip: "Not expected", lang: "Icelandic (English everywhere)", voice: "is-IS",
    phrases: phrases("Halló", "Takk", "Vinsamlegast", "Hvað kostar þetta?", "Hvar er klósettið?", "Reikninginn, takk", "Hjálp!") },
  GB: { ...all("999"), plugs: "G", volts: 230, left: true, tip: "10–12.5% if not already added", lang: "English" },
  HR: { police: "192", ambulance: "194", fire: "193", plugs: "C, F", volts: 230, tip: "Round up, or 10%", lang: "Croatian", voice: "hr-HR",
    phrases: phrases("Dobar dan", "Hvala", "Molim", "Koliko košta?", "Gdje je WC?", "Račun, molim", "Upomoć!") },
  SI: { police: "113", ambulance: "112", fire: "112", plugs: "C, F", volts: 230, tip: "Round up, or 10%", lang: "Slovene", voice: "sl-SI",
    phrases: phrases("Dober dan", "Hvala", "Prosim", "Koliko stane?", "Kje je stranišče?", "Račun, prosim", "Na pomoč!") },
  TR: { ...all("112"), plugs: "C, F", volts: 230, tip: "5–10% at restaurants", lang: "Turkish", voice: "tr-TR",
    phrases: phrases("Merhaba", "Teşekkür ederim", "Lütfen", "Ne kadar?", "Tuvalet nerede?", "Hesap, lütfen", "İmdat!") },
  GE: { ...all("112"), plugs: "C, F", volts: 220, tip: "10%, sometimes already added", lang: "Georgian", voice: "ka-GE",
    phrases: phrases("გამარჯობა|gamarjoba", "მადლობა|madloba", "თუ შეიძლება|tu sheidzleba", "რა ღირს?|ra ghirs?", "სად არის ტუალეტი?|sad aris tualeti?", "ანგარიში, თუ შეიძლება|angarishi, tu sheidzleba", "დამეხმარეთ!|damekhmaret!") },
  CN: { police: "110", ambulance: "120", fire: "119", plugs: "A, C, I", volts: 220, tip: "Not expected", lang: "Mandarin", voice: "zh-CN",
    phrases: phrases("你好|nǐ hǎo", "谢谢|xièxie", "请|qǐng", "多少钱？|duōshao qián?", "洗手间在哪里？|xǐshǒujiān zài nǎlǐ?", "买单|mǎidān", "救命！|jiùmìng!") },
  JP: { police: "110", ambulance: "119", fire: "119", plugs: "A, B", volts: 100, left: true, tip: "Don't tip; it can cause confusion", lang: "Japanese", voice: "ja-JP",
    phrases: phrases("こんにちは|konnichiwa", "ありがとうございます|arigatō gozaimasu", "お願いします|onegai shimasu", "いくらですか？|ikura desu ka?", "トイレはどこですか？|toire wa doko desu ka?", "お会計お願いします|o-kaikei onegai shimasu", "助けて！|tasukete!") },
  KR: { police: "112", ambulance: "119", fire: "119", plugs: "C, F", volts: 220, tip: "Not expected", lang: "Korean", voice: "ko-KR",
    phrases: phrases("안녕하세요|annyeonghaseyo", "감사합니다|gamsahamnida", "부탁합니다|butakhamnida", "얼마예요?|eolmayeyo?", "화장실이 어디예요?|hwajangsiri eodiyeyo?", "계산해 주세요|gyesanhae juseyo", "도와주세요!|dowajuseyo!") },
  IN: { ...all("112"), plugs: "C, D, M", volts: 230, left: true, tip: "10% at restaurants", lang: "Hindi & English", voice: "hi-IN",
    phrases: phrases("नमस्ते|namaste", "धन्यवाद|dhanyavaad", "कृपया|kripya", "यह कितने का है?|yah kitne ka hai?", "शौचालय कहाँ है?|shauchalay kahan hai?", "बिल दीजिए|bill dijiye", "बचाओ!|bachao!") },
  KH: { police: "117", ambulance: "119", fire: "118", plugs: "A, C, G", volts: 230, tip: "Appreciated: $1–2, or 10%", lang: "Khmer", voice: "km-KH",
    phrases: phrases("ជំរាបសួរ|chomreap suor", "អរគុណ|orkun", "សូម|soum", "ថ្លៃប៉ុន្មាន?|thlai ponman?", "បន្ទប់ទឹកនៅឯណា?|bantup tuek nov ae na?", "សូមគិតលុយ|soum kit luy", "ជួយផង!|chuoy phong!") },
  LA: { police: "191", ambulance: "195", fire: "190", plugs: "A, B, C, E, F", volts: 230, tip: "Appreciated, not expected", lang: "Lao", voice: "lo-LA",
    phrases: phrases("ສະບາຍດີ|sabaidee", "ຂອບໃຈ|khop jai", "ກະລຸນາ|kaluna", "ລາຄາເທົ່າໃດ?|laka thao dai?", "ຫ້ອງນ້ຳຢູ່ໃສ?|hong nam yu sai?", "ເກັບເງິນແດ່|kep ngoen dae", "ຊ່ວຍແດ່!|suay dae!") },
  VN: { police: "113", ambulance: "115", fire: "114", plugs: "A, C", volts: 220, tip: "Not expected; round up", lang: "Vietnamese", voice: "vi-VN",
    phrases: phrases("Xin chào", "Cảm ơn", "Làm ơn", "Bao nhiêu tiền?", "Nhà vệ sinh ở đâu?", "Tính tiền", "Cứu với!") },
  ID: { police: "110", ambulance: "118", fire: "113", plugs: "C, F", volts: 230, left: true, tip: "5–10% if no service charge", lang: "Indonesian", voice: "id-ID",
    phrases: phrases("Halo", "Terima kasih", "Tolong", "Berapa harganya?", "Di mana kamar kecil?", "Minta bonnya", "Tolong!") },
  JO: { ...all("911"), plugs: "C, D, F, G, J", volts: 230, tip: "10%, if service isn't included", lang: "Arabic", voice: "ar-JO", phrases: AR },
  EG: { police: "122", ambulance: "123", fire: "180", plugs: "C, F", volts: 220, tip: "Baksheesh: small notes for most help", lang: "Arabic", voice: "ar-EG", phrases: AR },
  MA: { police: "19", ambulance: "15", fire: "15", plugs: "C, E", volts: 220, tip: "10%, and small coins for help", lang: "Arabic & French", voice: "fr-FR", phrases: FR },
  TZ: { police: "112", ambulance: "115", fire: "114", plugs: "D, G", volts: 230, left: true, tip: "10%; safari guides expect a daily tip", lang: "Swahili & English", voice: "sw-TZ",
    phrases: phrases("Habari", "Asante", "Tafadhali", "Bei gani?", "Choo kiko wapi?", "Naomba bili", "Msaada!") },
  ZW: { ...all("999"), plugs: "D, G", volts: 240, left: true, tip: "10%; carry small US bills", lang: "English, Shona & Ndebele" },
  ZA: { police: "10111", ambulance: "10177", fire: "10177", plugs: "C, D, M, N", volts: 230, left: true, tip: "10–15% at restaurants", lang: "English & 11 others" },
  AU: { ...all("000"), plugs: "I", volts: 230, left: true, tip: "Not expected", lang: "English" },
  NZ: { ...all("111"), plugs: "I", volts: 230, left: true, tip: "Not expected", lang: "English" },
};

// 112 works across the EU and its neighbours, so custom trips there still get a number.
const DIAL_112 = new Set("AT BE BG CY CZ DE DK EE FI HU IE LI LT LU LV MT NL NO PL PT RO SE SK AD MC SM".split(" "));
export const emergencyFor = (cc: string) => {
  const c = COUNTRIES[cc];
  if (c) return { police: c.police, ambulance: c.ambulance, fire: c.fire };
  return DIAL_112.has(cc) ? all("112") : undefined;
};

const SLUGS: Record<string, string> = { TR: "turkey", LA: "laos", VN: "vietnam" };
/** US State Department page for a country. */
export const stateDeptURL = (cc: string, country: string) =>
  `https://travel.state.gov/en/international-travel/travel-advisories/${
    SLUGS[cc] ?? country.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")
  }.html`;

/** Arrival airport → IANA time zone, for the built-in trips. */
export const TZ_BY_AIRPORT: Record<string, string> = {
  ABQ: "America/Denver", AMM: "Asia/Amman", BCN: "Europe/Madrid", BZN: "America/Denver", CAI: "Africa/Cairo", CDG: "Europe/Paris",
  CNS: "Australia/Brisbane", CPT: "Africa/Johannesburg", CUN: "America/Cancun", CUZ: "America/Lima", DEL: "Asia/Kolkata", DPS: "Asia/Makassar",
  DRO: "America/Denver", FCO: "Europe/Rome", FLG: "America/Phoenix", GDL: "America/Mexico_City", GIG: "America/Sao_Paulo", GPS: "Pacific/Galapagos",
  HAN: "Asia/Ho_Chi_Minh", IGR: "America/Argentina/Buenos_Aires", INV: "Europe/London", IPC: "Pacific/Easter", IST: "Europe/Istanbul",
  JRO: "Africa/Dar_es_Salaam", JTR: "Europe/Athens", KEF: "Atlantic/Reykjavik", KIX: "Asia/Tokyo", LGB: "America/Los_Angeles", LIH: "Pacific/Honolulu",
  LJU: "Europe/Ljubljana", LPQ: "Asia/Vientiane", NAP: "Europe/Rome", OAX: "America/Mexico_City", PEK: "Asia/Shanghai", PHX: "America/Phoenix",
  PNT: "America/Punta_Arenas", PSP: "America/Los_Angeles", RAK: "Africa/Casablanca", SAI: "Asia/Phnom_Penh", SJC: "America/Los_Angeles",
  SJD: "America/Mazatlan", SYD: "Australia/Sydney", TBS: "Asia/Tbilisi", TUS: "America/Phoenix", UYU: "America/La_Paz", VFA: "Africa/Harare",
  YYC: "America/Edmonton", ZAG: "Europe/Zagreb", ZQN: "Pacific/Auckland", ZRH: "Europe/Zurich",
};

const EURO = "AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK AD MC SM VA ME XK BG";
export const CURRENCY_BY_COUNTRY: Record<string, string> = {
  ...Object.fromEntries(EURO.split(" ").map((c) => [c, "EUR"])),
  ...Object.fromEntries(
    ("US:USD EC:USD KH:USD SV:USD PA:USD PR:USD GU:USD VI:USD ZW:USD CA:CAD MX:MXN GT:GTQ BZ:BZD HN:HNL NI:NIO CR:CRC CU:CUP DO:DOP JM:JMD BS:BSD BB:BBD TT:TTD AW:AWG HT:HTG " +
      "BR:BRL PE:PEN AR:ARS CL:CLP BO:BOB CO:COP UY:UYU PY:PYG VE:VES GY:GYD SR:SRD GB:GBP CH:CHF LI:CHF NO:NOK SE:SEK DK:DKK FO:DKK GL:DKK IS:ISK PL:PLN CZ:CZK HU:HUF RO:RON " +
      "RS:RSD BA:BAM MK:MKD AL:ALL MD:MDL UA:UAH TR:TRY GE:GEL AM:AMD AZ:AZN RU:RUB BY:BYN CN:CNY HK:HKD MO:MOP TW:TWD JP:JPY KR:KRW MN:MNT IN:INR NP:NPR LK:LKR BD:BDT PK:PKR " +
      "BT:BTN MV:MVR TH:THB LA:LAK VN:VND MM:MMK MY:MYR SG:SGD ID:IDR PH:PHP BN:BND TL:USD KZ:KZT UZ:UZS KG:KGS TJ:TJS JO:JOD IL:ILS LB:LBP AE:AED SA:SAR QA:QAR OM:OMR KW:KWD " +
      "BH:BHD EG:EGP MA:MAD TN:TND DZ:DZD TZ:TZS KE:KES UG:UGX RW:RWF ET:ETB ZA:ZAR NA:NAD BW:BWP ZM:ZMW MZ:MZN MG:MGA MU:MUR SC:SCR GH:GHS NG:NGN SN:XOF CI:XOF CV:CVE " +
      "AU:AUD NZ:NZD FJ:FJD PF:XPF NC:XPF WS:WST TO:TOP VU:VUV PG:PGK")
      .split(" ")
      .map((p) => p.split(":") as [string, string]),
  ),
};
