const MARKET = "DE";
import { CITY_STEMS, AIRPORTS } from "./arptinfo.js"
import { renderAirportRoute } from "./route-map.js"
const STRINGS = {
  enterBoth: "Įveskite miestą ir datą.",
  searching: "Ieškoma...",
  locationFailed: "Nepavyko nustatyti jūsų vietos. Įveskite išvykimo miestą laukelyje „Iš“.",
  airportNotFound: (city) => `Oro uostas nerastas: „${city}“`,
  requestFailed: (status) => `Užklausa nepavyko`,
  earlyDate: "Data įvesta į praeitį.",
  invalidDate: "Netinkamai įvesta data.",
  noFlights:
    "Skrydžių nerasta. Pabandykite kitą datą arba įveskite didesnį netoliese esantį miestą laukelyje „Iš“.",
  direct: "Tiesioginis",
  unverified: "nepatvirtinta",
  kmAway: (km) => `artimiausias oro uostas: ~${km} km nuo jūsų`,
};



function normalize(text) {
  return text
    .trim()
    .toLocaleLowerCase("lt")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ");
}

function findKnownCity(input) {
  const n = normalize(input);
  for (const [stem, name, code] of CITY_STEMS) {
    if (n.startsWith(stem) && n.length - stem.length <= 4) return { code, name };
  }
  return null;
}

function distanceKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function nearestAirport({ lat, lon }) {
  let best = null;
  for (const [code, name, aLat, aLon] of AIRPORTS) {
    const km = distanceKm(lat, lon, aLat, aLon);
    if (!best || km < best.km) best = { code, name, km: Math.round(km) };
  }
  return best;
}

async function getUserLocation() {
  try {
    const pos = await new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000 })
    );
    return { lat: pos.coords.latitude, lon: pos.coords.longitude };
  } catch {}
  const res = await fetch("https://ipwho.is/");
  const d = await res.json();
  if (!d.success || typeof d.latitude !== "number") throw new Error(STRINGS.locationFailed);
  return { lat: d.latitude, lon: d.longitude };
}

async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof data.error === "object" ? data.error?.message : data.error;
    const err = new Error(
      `${STRINGS.requestFailed(res.status)}: ${path.split("?")[0]}${detail || data.message ? " – " + (detail || data.message) : ""}`
    );
    err.status = res.status;
    throw err;
  }
  return data;
}

async function cityToAirport(city) {
  const typed = city.trim();
  if (/^[A-Za-z]{3}$/.test(typed)) {
    const code = typed.toUpperCase();
    const listed = AIRPORTS.find((a) => a[0] === code);
    return { code, name: listed ? listed[1] : code };
  }
  const known = findKnownCity(typed);
  if (known) return { ...known, city: known.name };
  const candidates = [...new Set([normalize(typed), typed])].filter((c) => c.length >= 2);
  for (const query of candidates) {
    let list = [];
    try {
      list = await api(`/api/airports?q=${encodeURIComponent(query)}&limit=5`);
    } catch (e) {
      if (e.status !== 404) throw e;
    }
    if (list.length) return list[0];
  }
  throw new Error(STRINGS.airportNotFound(typed));
}

function searchFlights(origin, destination, date) {
  return api("/api/fares/one-way", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ origin, destination, departure_date: date, market: MARKET }),
  });
}

async function findFlights(destCity, date, originOverride) {
  const origin = originOverride
    ? await cityToAirport(originOverride)
    : nearestAirport(await getUserLocation());
  const dest = await cityToAirport(destCity);
  const result = await searchFlights(origin.code, dest.code, date);
  return {
    origin,
    dest,
    destCity: dest.city || dest.name,
    itineraries: result.itineraries || [],
  };
}

function formatPrice(amount, currency) {
  try {
    return new Intl.NumberFormat("lt-LT", { style: "currency", currency }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

function fmtDuration(mins) {
  return `${Math.floor(mins / 60)} val. ${mins % 60} min.`;
}

function fmtTime(iso) {
  return iso.replace("T", " ").slice(0, 16);
}

function fmtStops(n) {
  if (n === 0) return STRINGS.direct;
  const word =
    n % 10 === 1 && n % 100 !== 11
      ? "persėdimas"
      : n % 10 === 0 || (n % 100 >= 11 && n % 100 <= 19)
      ? "persėdimų"
      : "persėdimai";
  return `${n} ${word}`;
}

function renderResults({ origin, dest, itineraries }, out) {
  out.textContent = "";
  const header = document.createElement("p");
  header.textContent =
    `${origin.name} (${origin.code}) → ${dest.name} (${dest.code})` +
    (origin.km !== undefined ? ` · ${STRINGS.kmAway(origin.km)}` : "");
  out.appendChild(header);

  const mapElement = document.createElement("div");
  mapElement.id = "route-map";
  out.appendChild(mapElement);
  renderAirportRoute(origin.code, dest.code, mapElement);

  const usable = itineraries
    .filter((it) => it.price && it.price.amount > 0 && it.outbound?.segments?.length)
    .sort((a, b) => a.price.amount - b.price.amount)
    .slice(0, 10);

  if (!usable.length) {
    const none = document.createElement("p");
    none.textContent = STRINGS.noFlights;
    out.appendChild(none);
    return;
  }

  for (const it of usable) {
    const seg = it.outbound.segments;
    const first = seg[0];
    const last = seg[seg.length - 1];
    const row = document.createElement("div");
    row.className = "offer";
    const price = document.createElement("strong");
    price.textContent = formatPrice(it.price.amount, it.price.currency);
    const details = document.createElement("span");
    details.textContent =
      (it.price.status === "unverified" ? ` (${STRINGS.unverified})` : "") +
      ` | ${fmtTime(first.departure_time_local)} → ${fmtTime(last.arrival_time_local)}` +
      ` | ${it.outbound.duration_minutes ? fmtDuration(it.outbound.duration_minutes) : ""}` +
      ` | ${fmtStops(seg.length - 1)}` +
      ` | ${it.outbound.carrier || first.marketing_carrier_code}`;
    row.append(price, details);
    out.appendChild(row);
  }
}

async function showCityInfo(city) {
  const box = document.getElementById("cityinfo");
  if (!box) return;
  box.textContent = "";
  try {
    const res = await fetch(`/city-info?city=${encodeURIComponent(city)}`);
    const { results = [] } = await res.json();
    for (const r of results) {
      if (!/^https?:\/\//.test(r.url)) continue;
      const p = document.createElement("p");
      const a = document.createElement("a");
      a.href = r.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = r.title;
      p.append(a, document.createElement("br"), r.snippet);
      box.appendChild(p);
    }
  } catch {
  }
}
document.getElementById("search").addEventListener("click", async () => {
  const city = document.getElementById("city").value.trim();
  const date = document.getElementById("date").value;
  const originInput = document.getElementById("origin");
  const originOverride = originInput ? originInput.value.trim() : "";
  const out = document.getElementById("results");

  if (!city || !date) {
    out.textContent = STRINGS.enterBoth;
    return;
  }

  // Check date format and calendar validity
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);

  if (!match) {
    out.textContent = STRINGS.invalidDate;
    return;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const leapYear =
    year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

  const daysInMonth = [
    31, leapYear ? 29 : 28, 31, 30, 31, 30,
    31, 31, 30, 31, 30, 31
  ];

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth[month - 1]
  ) {
    out.textContent = STRINGS.invalidDate;
    return;
  }

  // Check whether the date is in the past
  const now = new Date();
  const today =
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  if (date < today) {
    out.textContent = STRINGS.earlyDate;
    return;
  }

  // Check whether the date is more than 400 days in the future
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + 400);

  const maxDateString =
    `${maxDate.getFullYear()}-${String(maxDate.getMonth() + 1).padStart(2, "0")}-${String(maxDate.getDate()).padStart(2, "0")}`;

  if (date > maxDateString) {
    out.textContent = STRINGS.invalidDate;
    return;
  }

  out.textContent = STRINGS.searching;
  try {
    const result = await findFlights(city, date, originOverride);
    renderResults(result, out);
    showCityInfo(result.destCity);
  } catch (err) {
    out.textContent = err.message;
  }
});

