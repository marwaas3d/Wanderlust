const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const API = {
  countries:
    "https://restcountries.com/v3.1/all?fields=name,cca2,capital,region,subregion,population,area,flags,currencies,languages,borders,idd,car,startOfWeek,latlng,timezones,maps",
  holidays: (year, code) =>
    `https://date.nager.at/api/v3/PublicHolidays/${year}/${code}`,
  geo: (city) =>
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
  weather: (lat, lon) =>
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max&timezone=auto`,
  sun: (lat, lon) =>
    `https://api.sunrise-sunset.org/json?lat=${lat}&lng=${lon}&formatted=0`,
  rates: (base) => `https://api.frankfurter.app/latest?from=${base}`,
};

const state = {
  countries: [],
  country: null,
  city: "Cairo",
  year: String(new Date().getFullYear()),
  holidays: [],
  coords: { latitude: 30.0444, longitude: 31.2357 },
  plans: JSON.parse(localStorage.getItem("wanderlust-plans") || "[]"),
  currentView: "dashboard",
};

const currencyNames = {
  USD: "US Dollar",
  EUR: "Euro",
  GBP: "British Pound",
  EGP: "Egyptian Pound",
  AED: "UAE Dirham",
  SAR: "Saudi Riyal",
  JPY: "Japanese Yen",
  CAD: "Canadian Dollar",
  INR: "Indian Rupee",
  AUD: "Australian Dollar",
  CHF: "Swiss Franc",
};
const currencyFlags = {
  USD: "us",
  EUR: "eu",
  GBP: "gb",
  EGP: "eg",
  AED: "ae",
  SAR: "sa",
  JPY: "jp",
  CAD: "ca",
  INR: "in",
  AUD: "au",
  CHF: "ch",
};
const weatherMap = {
  0: ["Clear sky", "sun"],
  1: ["Mainly clear", "sun"],
  2: ["Partly cloudy", "cloud-sun"],
  3: ["Cloudy", "cloud"],
  45: ["Fog", "smog"],
  48: ["Fog", "smog"],
  51: ["Light drizzle", "cloud-rain"],
  61: ["Rain", "cloud-rain"],
  63: ["Rain", "cloud-showers-heavy"],
  65: ["Heavy rain", "cloud-showers-heavy"],
  71: ["Snow", "snowflake"],
  80: ["Showers", "cloud-rain"],
  95: ["Thunderstorm", "bolt"],
};

function esc(v) {
  return String(v ?? "").replace(
    /[&<>'"]/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[
        c
      ],
  );
}
function fmtDate(d, opts = {}) {
  return new Date(d).toLocaleDateString("en-US", opts);
}
function savePlans() {
  localStorage.setItem("wanderlust-plans", JSON.stringify(state.plans));
  updatePlanBadges();
}
function notify(msg, icon = "success") {
  if (window.Swal)
    Swal.fire({
      toast: true,
      position: "top-end",
      timer: 1800,
      showConfirmButton: false,
      icon,
      title: msg,
    });
  else alert(msg);
}
function loading(on, text = "Loading...") {
  $("#loading-text").textContent = text;
  $("#loading-overlay").classList.toggle("hidden", !on);
}
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

function setView(view) {
  if (!view) return;
  const panel = $(`#${view}-view`);
  if (!panel) return;
  state.currentView = view;
  $$(".view").forEach((v) => v.classList.remove("active"));
  panel.classList.add("active");
  if (location.hash !== "#" + view) history.replaceState(null, "", "#" + view);
  $$(".nav-item").forEach((a) =>
    a.classList.toggle("active", a.dataset.view === view),
  );
  const titles = {
    dashboard: [
      "Dashboard",
      "Welcome back! Ready to plan your next adventure?",
    ],
    holidays: [
      "Public Holidays Explorer",
      "Browse holidays and plan around them",
    ],
    events: ["Events Explorer", "Discover local events and activities"],
    weather: ["Weather Forecast", "Check the 7-day forecast"],
    "long-weekends": ["Long Weekend Finder", "Find holidays near weekends"],
    currency: ["Currency Converter", "Convert money with live exchange rates"],
    "sun-times": ["Sunrise & Sunset Times", "Plan around golden hour"],
    "my-plans": ["My Saved Plans", "Everything you saved in one place"],
  };
  $("#page-title").textContent = titles[view]?.[0] || "Wanderlust";
  $("#page-subtitle").textContent = titles[view]?.[1] || "";
  if (view === "my-plans") renderPlans();
  if (window.innerWidth < 900) toggleSidebar(false);
}
function toggleSidebar(open) {
  $("#sidebar").classList.toggle("open", open);
  $("#sidebar-overlay").classList.toggle("hidden", !open);
}

async function initCountries() {
  const select = $("#global-country");
  try {
    const data = await getJSON(API.countries);
    state.countries = data.sort((a, b) =>
      a.name.common.localeCompare(b.name.common),
    );
    select.innerHTML =
      '<option value="">Select Country</option>' +
      state.countries
        .map(
          (c) =>
            `<option value="${c.cca2}">${flagEmoji(c.cca2)} ${esc(c.name.common)}</option>`,
        )
        .join("");
    select.value = "EG";
    state.country =
      state.countries.find((c) => c.cca2 === "EG") || state.countries[0];
    $("#stat-countries").textContent = state.countries.length + "+";
  } catch (e) {
    state.country = {
      cca2: "EG",
      name: { common: "Egypt", official: "Arab Republic of Egypt" },
      capital: ["Cairo"],
      region: "Africa",
      subregion: "Northern Africa",
      flags: { png: "https://flagcdn.com/w160/eg.png" },
      currencies: { EGP: { name: "Egyptian Pound", symbol: "£" } },
      languages: { ara: "Arabic" },
      latlng: [26.8, 30.8],
    };
  }
  updateCityOptions();
  updateYears();
  await explore(false);
}
function updateYears() {
  const y = new Date().getFullYear();
  $("#global-year").innerHTML = [y, y + 1, y + 2, y + 3]
    .map((v) => `<option value="${v}">${v}</option>`)
    .join("");
  $("#global-year").value = state.year;
}
function updateCityOptions() {
  const c = state.country;
  const cities = [...(c?.capital || [])];
  if (c?.cca2 === "EG")
    cities.push("Alexandria", "Giza", "Luxor", "Aswan", "Sharm El Sheikh");
  if (c?.cca2 === "US")
    cities.push("New York", "Los Angeles", "Chicago", "Miami");
  if (c?.cca2 === "GB") cities.push("London", "Manchester", "Edinburgh");
  if (cities.length === 0) cities.push(c?.name?.common || "City");
  $("#global-city").innerHTML = [...new Set(cities)]
    .map((x) => `<option value="${esc(x)}">${esc(x)}</option>`)
    .join("");
  state.city = cities[0];
  $("#global-city").value = state.city;
}
function flagEmoji(code) {
  return (
    code?.replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt())) ||
    "🏳️"
  );
}

async function explore(showToast = true) {
  const code = $("#global-country").value;
  state.country = state.countries.find((c) => c.cca2 === code) || state.country;
  state.city = $("#global-city").value || state.country?.capital?.[0] || "";
  state.year = $("#global-year").value;
  loading(true, "Exploring destination...");
  try {
    renderCountry();
    await Promise.allSettled([
      loadHolidays(),
      loadCoords().then(() =>
        Promise.allSettled([renderWeather(), renderSunTimes()]),
      ),
      renderCurrency(),
      renderEvents(),
    ]);
    renderLongWeekends();
    updateHeaders();
    if (showToast) notify("Destination loaded");
  } finally {
    loading(false);
  }
}
function renderCountry() {
  const c = state.country,
    code = c.cca2.toLowerCase(),
    curr = Object.entries(c.currencies || {}),
    langs = Object.values(c.languages || {});
  $("#selected-country-flag").src =
    c.flags?.png || `https://flagcdn.com/w80/${code}.png`;
  $("#selected-country-name").textContent = c.name.common;
  $("#selected-city-name").textContent = state.city ? `• ${state.city}` : "";
  $("#dashboard-country-info").innerHTML =
    `<div class="dashboard-country-header"><img src="${c.flags?.png || `https://flagcdn.com/w160/${code}.png`}" alt="${esc(c.name.common)}" class="dashboard-country-flag"><div class="dashboard-country-title"><h3>${esc(c.name.common)}</h3><p class="official-name">${esc(c.name.official || c.name.common)}</p><span class="region"><i class="fa-solid fa-location-dot"></i> ${esc(c.region || "-")} • ${esc(c.subregion || "-")}</span></div></div><div class="dashboard-local-time"><div class="local-time-display"><i class="fa-solid fa-clock"></i><span class="local-time-value" id="country-local-time">--:--</span><span class="local-time-zone">${esc((c.timezones || [])[0] || "Local time")}</span></div></div><div class="dashboard-country-grid">${detail("building-columns", "Capital", (c.capital || ["-"]).join(", "))}${detail("users", "Population", Number(c.population || 0).toLocaleString())}${detail("ruler-combined", "Area", Number(c.area || 0).toLocaleString() + " km²")}${detail("globe", "Continent", c.region || "-")}${detail("phone", "Calling Code", `${c.idd?.root || ""}${c.idd?.suffixes?.[0] || ""}` || "-")}${detail("car", "Driving Side", c.car?.side || "-")}${detail("calendar-week", "Week Starts", c.startOfWeek || "-")}</div><div class="dashboard-country-extras"><div class="dashboard-country-extra"><h4><i class="fa-solid fa-coins"></i> Currency</h4><div class="extra-tags">${curr.map(([k, v]) => `<span class="extra-tag">${esc(v.name)} (${k} ${esc(v.symbol || "")})</span>`).join("") || '<span class="extra-tag">-</span>'}</div></div><div class="dashboard-country-extra"><h4><i class="fa-solid fa-language"></i> Languages</h4><div class="extra-tags">${langs.map((l) => `<span class="extra-tag">${esc(l)}</span>`).join("") || '<span class="extra-tag">-</span>'}</div></div><div class="dashboard-country-extra"><h4><i class="fa-solid fa-map-location-dot"></i> Neighbors</h4><div class="extra-tags">${(c.borders || []).map((b) => `<span class="extra-tag border-tag">${b}</span>`).join("") || '<span class="extra-tag">None listed</span>'}</div></div></div><div class="dashboard-country-actions"><a href="${c.maps?.googleMaps || `https://www.google.com/maps/place/${encodeURIComponent(c.name.common)}`}" target="_blank" class="btn-map-link"><i class="fa-solid fa-map"></i> View on Google Maps</a></div>`;
  tickTime();
}
function detail(icon, label, value) {
  return `<div class="dashboard-country-detail"><i class="fa-solid fa-${icon}"></i><span class="label">${label}</span><span class="value">${esc(value)}</span></div>`;
}
function tickTime() {
  const el = $("#country-local-time");
  if (el) el.textContent = new Date().toLocaleTimeString("en-US");
}

async function loadHolidays() {
  try {
    state.holidays = await getJSON(
      API.holidays(state.year, state.country.cca2),
    );
  } catch {
    state.holidays = [];
  }
  $("#stat-holidays").textContent = state.holidays.length || "-";
  renderHolidays();
}
function renderHolidays() {
  $("#holidays-content").innerHTML = state.holidays.length
    ? state.holidays
        .map((h) => {
          const d = new Date(h.date);
          return `<div class="holiday-card"><div class="holiday-card-header"><div class="holiday-date-box"><span class="day">${d.getDate()}</span><span class="month">${fmtDate(d, { month: "short" })}</span></div><button class="holiday-action-btn" data-save='${esc(JSON.stringify({ type: "holiday", title: h.localName || h.name, date: h.date, subtitle: h.name, country: state.country.name.common }))}'><i class="fa-regular fa-heart"></i></button></div><h3>${esc(h.localName || h.name)}</h3><p class="holiday-name">${esc(h.name)}</p><div class="holiday-card-footer"><span class="holiday-day-badge"><i class="fa-regular fa-calendar"></i> ${fmtDate(d, { weekday: "long" })}</span><span class="holiday-type-badge">${esc((h.types || ["Public"])[0])}</span></div></div>`;
        })
        .join("")
    : empty(
        "calendar-xmark",
        "No holidays found",
        "Try another country or year.",
      );
}
async function loadCoords() {
  const g = await getJSON(API.geo(state.city));
  const r = g.results?.[0];
  if (r) state.coords = { latitude: r.latitude, longitude: r.longitude };
  else if (state.country?.latlng)
    state.coords = {
      latitude: state.country.latlng[0],
      longitude: state.country.latlng[1],
    };
}
async function renderWeather() {
  try {
    const w = await getJSON(
      API.weather(state.coords.latitude, state.coords.longitude),
    );
    const cur = w.current,
      daily = w.daily,
      hourly = w.hourly;
    const [condition, icon] = weatherMap[cur.weather_code] || [
      "Weather",
      "cloud",
    ];
    $("#weather-content").innerHTML =
      `<div class="weather-hero-card weather-sunny"><div class="weather-location"><i class="fa-solid fa-location-dot"></i><span>${esc(state.city)}</span><span class="weather-time">${fmtDate(new Date(), { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span></div><div class="weather-hero-main"><div class="weather-hero-left"><div class="weather-hero-icon"><i class="fa-solid fa-${icon}"></i></div><div class="weather-hero-temp"><span class="temp-value">${Math.round(cur.temperature_2m)}</span><span class="temp-unit">°C</span></div></div><div class="weather-hero-right"><div class="weather-condition">${condition}</div><div class="weather-feels">Feels like ${Math.round(cur.apparent_temperature)}°C</div><div class="weather-high-low"><span class="high"><i class="fa-solid fa-arrow-up"></i> ${Math.round(daily.temperature_2m_max[0])}°</span><span class="low"><i class="fa-solid fa-arrow-down"></i> ${Math.round(daily.temperature_2m_min[0])}°</span></div></div></div></div><div class="weather-details-grid">${wdetail("droplet", "Humidity", cur.relative_humidity_2m + "%")}${wdetail("wind", "Wind", cur.wind_speed_10m + " km/h")}${wdetail("sun", "UV Index", Math.round(daily.uv_index_max[0] || 0))}${wdetail("cloud-rain", "Precipitation", (daily.precipitation_probability_max[0] || 0) + "%")}</div><div class="weather-section"><h3 class="weather-section-title"><i class="fa-solid fa-clock"></i> Hourly Forecast</h3><div class="hourly-scroll">${hourly.time
        .slice(0, 12)
        .map(
          (t, i) =>
            `<div class="hourly-item ${i === 0 ? "now" : ""}"><span class="hourly-time">${i === 0 ? "Now" : fmtDate(t, { hour: "numeric" })}</span><div class="hourly-icon"><i class="fa-solid fa-${(weatherMap[hourly.weather_code[i]] || ["", "cloud"])[1]}"></i></div><span class="hourly-temp">${Math.round(hourly.temperature_2m[i])}°</span></div>`,
        )
        .join(
          "",
        )}</div></div><div class="weather-section"><h3 class="weather-section-title"><i class="fa-solid fa-calendar-days"></i> 7-Day Forecast</h3><div class="daily-forecast-list">${daily.time.map((t, i) => `<div class="daily-forecast-item"><span>${fmtDate(t, { weekday: "short", month: "short", day: "numeric" })}</span><span><i class="fa-solid fa-${(weatherMap[daily.weather_code[i]] || ["", "cloud"])[1]}"></i> ${Math.round(daily.temperature_2m_max[i])}° / ${Math.round(daily.temperature_2m_min[i])}°</span></div>`).join("")}</div></div>`;
  } catch {
    $("#weather-content").innerHTML = empty(
      "cloud-bolt",
      "Weather unavailable",
      "Please try another city.",
    );
  }
}
function wdetail(icon, label, value) {
  return `<div class="weather-detail-card"><div class="detail-icon"><i class="fa-solid fa-${icon}"></i></div><div class="detail-info"><span class="detail-label">${label}</span><span class="detail-value">${value}</span></div></div>`;
}
function renderLongWeekends() {
  const hol = state.holidays.map((h) => ({
    name: h.localName || h.name,
    date: new Date(h.date),
  }));
  const items = [];
  hol.forEach((h) => {
    let start = new Date(h.date),
      end = new Date(h.date);
    while ([5, 6].includes(start.getDay())) start.setDate(start.getDate() - 1);
    while ([5, 6].includes(end.getDay()) || end.getTime() === h.date.getTime())
      end.setDate(end.getDate() + 1);
    end.setDate(end.getDate() - 1);
    const days = Math.round((end - start) / 86400000) + 1;
    if (days >= 3) items.push({ title: h.name, start, end, days });
  });
  $("#lw-content").innerHTML = items.length
    ? items
        .slice(0, 8)
        .map(
          (l, i) =>
            `<div class="lw-card"><div class="lw-card-header"><span class="lw-badge"><i class="fa-solid fa-calendar-days"></i> ${l.days} Days</span><button class="holiday-action-btn" data-save='${esc(JSON.stringify({ type: "longweekend", title: l.title, date: `${fmtDate(l.start)} - ${fmtDate(l.end)}`, country: state.country.name.common }))}'><i class="fa-regular fa-heart"></i></button></div><h3>${esc(l.title)}</h3><div class="lw-dates"><i class="fa-regular fa-calendar"></i> ${fmtDate(l.start, { month: "short", day: "numeric" })} - ${fmtDate(l.end, { month: "short", day: "numeric", year: "numeric" })}</div><div class="lw-info-box success"><i class="fa-solid fa-check-circle"></i> Great mini-trip opportunity</div></div>`,
        )
        .join("")
    : empty("umbrella-beach", "No long weekends found", "Try another year.");
}
function renderEvents() {
  const imgs = [
    "1493225457124-a3eb161ffa5f",
    "1461896836934-ffe607ba8211",
    "1507676184212-d03ab07a01bf",
    "1514320291840-2e0a9bf2a9ae",
  ];
  const cats = ["Music", "Sports", "Arts", "Culture"];
  $("#events-content").innerHTML = imgs
    .map((id, i) => {
      const title = `${cats[i]} event in ${state.city}`;
      return `<div class="event-card"><div class="event-card-image"><img src="https://images.unsplash.com/photo-${id}?w=400&h=200&fit=crop" alt="${title}"><span class="event-card-category">${cats[i]}</span><button class="event-card-save" data-save='${esc(JSON.stringify({ type: "event", title, date: `${state.year}-${String(i + 2).padStart(2, "0")}-15`, country: state.country.name.common, city: state.city }))}'><i class="fa-regular fa-heart"></i></button></div><div class="event-card-body"><h3>${title}</h3><div class="event-card-info"><div><i class="fa-regular fa-calendar"></i>${fmtDate(`${state.year}-${i + 2}-15`, { month: "short", day: "numeric", year: "numeric" })} at 20:00</div><div><i class="fa-solid fa-location-dot"></i>${state.city} Cultural Center</div></div><div class="event-card-footer"><button class="btn-event" data-save='${esc(JSON.stringify({ type: "event", title, country: state.country.name.common, city: state.city }))}'><i class="fa-regular fa-heart"></i> Save</button><a href="https://www.google.com/search?q=${encodeURIComponent(title)}" target="_blank" class="btn-buy-ticket"><i class="fa-solid fa-ticket"></i> Search</a></div></div></div>`;
    })
    .join("");
}
async function renderCurrency() {
  const codes = [
    "USD",
    "EUR",
    "GBP",
    "EGP",
    "AED",
    "SAR",
    "JPY",
    "CAD",
    "INR",
    "AUD",
    "CHF",
  ];
  ["currency-from", "currency-to"].forEach((id) => {
    $("#" + id).innerHTML = codes
      .map(
        (c) => `<option value="${c}">${c} - ${currencyNames[c] || c}</option>`,
      )
      .join("");
  });
  $("#currency-from").value = "USD";
  $("#currency-to").value =
    Object.keys(state.country.currencies || {})[0] || "EGP";
  await convertCurrency();
}
async function convertCurrency() {
  const amount = parseFloat($("#currency-amount").value) || 0,
    from = $("#currency-from").value,
    to = $("#currency-to").value;
  try {
    const data = await getJSON(API.rates(from));
    const rate = from === to ? 1 : data.rates[to];
    const out = amount * rate;
    $("#currency-result").innerHTML =
      `<div class="conversion-display"><div class="conversion-from"><span class="amount">${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span><span class="currency-code">${from}</span></div><div class="conversion-equals"><i class="fa-solid fa-equals"></i></div><div class="conversion-to"><span class="amount">${out.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span><span class="currency-code">${to}</span></div></div><div class="exchange-rate-info"><p>1 ${from} = ${rate.toFixed(4)} ${to}</p><small>Last updated: ${data.date}</small></div>`;
    $("#popular-currencies").innerHTML = Object.entries(data.rates)
      .filter(([c]) =>
        ["EUR", "GBP", "EGP", "AED", "SAR", "JPY", "CAD", "INR"].includes(c),
      )
      .map(
        ([c, r]) =>
          `<div class="popular-currency-card"><img src="https://flagcdn.com/w40/${currencyFlags[c] || "un"}.png" alt="${c}" class="flag"><div class="info"><div class="code">${c}</div><div class="name">${currencyNames[c] || c}</div></div><div class="rate">${r.toFixed(4)}</div></div>`,
      )
      .join("");
  } catch {
    notify("Currency service unavailable", "warning");
  }
}
async function renderSunTimes() {
  try {
    const data = await getJSON(
      API.sun(state.coords.latitude, state.coords.longitude),
    );
    const r = data.results;
    const dayMs = new Date(r.sunset) - new Date(r.sunrise);
    const hours = Math.floor(dayMs / 3600000),
      mins = Math.round((dayMs % 3600000) / 60000);
    $("#sun-times-content").innerHTML =
      `<div class="sun-main-card"><div class="sun-main-header"><div class="sun-location"><h2><i class="fa-solid fa-location-dot"></i> ${esc(state.city)}</h2><p>Sun times for your selected location</p></div><div class="sun-date-display"><div class="date">${fmtDate(new Date(), { month: "long", day: "numeric", year: "numeric" })}</div><div class="day">${fmtDate(new Date(), { weekday: "long" })}</div></div></div><div class="sun-times-grid">${sunCard("moon", "Dawn", r.civil_twilight_begin, "Civil Twilight")}${sunCard("sun", "Sunrise", r.sunrise, "Golden Hour Start")}${sunCard("sun", "Solar Noon", r.solar_noon, "Sun at Highest")}${sunCard("sun", "Sunset", r.sunset, "Golden Hour End")}${sunCard("moon", "Dusk", r.civil_twilight_end, "Civil Twilight")}${sunCard("hourglass-half", "Day Length", `${hours}h ${mins}m`, "Total Daylight", true)}</div></div>`;
  } catch {
    $("#sun-times-content").innerHTML = empty(
      "sun",
      "Sun data unavailable",
      "Please try another city.",
    );
  }
}
function sunCard(icon, label, time, sub, raw = false) {
  return `<div class="sun-time-card"><div class="icon"><i class="fa-solid fa-${icon}"></i></div><div class="label">${label}</div><div class="time">${raw ? time : new Date(time).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</div><div class="sub-label">${sub}</div></div>`;
}
function updateHeaders() {
  const badge = `<div class="current-selection-badge"><img src="https://flagcdn.com/w40/${state.country.cca2.toLowerCase()}.png" alt="${esc(state.country.name.common)}" class="selection-flag"><span>${esc(state.country.name.common)}</span><span class="selection-city">• ${esc(state.city)}</span><span class="selection-year">${state.year}</span></div>`;
  $$(".view-header-selection").forEach((x) => (x.innerHTML = badge));
}
function empty(icon, title, msg) {
  return `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-${icon}"></i></div><h3>${title}</h3><p>${msg}</p><button class="btn-primary" data-view-target="dashboard"><i class="fa-solid fa-house"></i> Go to Dashboard</button></div>`;
}

function addPlan(raw) {
  const item = typeof raw === "string" ? JSON.parse(raw) : raw;
  item.id = Date.now();
  state.plans.unshift(item);
  savePlans();
  notify("Saved to My Plans");
}
function updatePlanBadges() {
  const n = state.plans.length;
  $("#plans-count").textContent = n;
  $("#plans-count").classList.toggle("hidden", !n);
  $("#stat-saved").textContent = n;
  $("#filter-all-count").textContent = n;
  $("#filter-holiday-count").textContent = state.plans.filter(
    (p) => p.type === "holiday",
  ).length;
  $("#filter-event-count").textContent = state.plans.filter(
    (p) => p.type === "event",
  ).length;
  $("#filter-lw-count").textContent = state.plans.filter(
    (p) => p.type === "longweekend",
  ).length;
}
function renderPlans(filter = "all") {
  updatePlanBadges();
  const arr =
    filter === "all"
      ? state.plans
      : state.plans.filter((p) => p.type === filter);
  $("#plans-content").innerHTML = arr.length
    ? arr
        .map(
          (p) =>
            `<div class="holiday-card"><div class="holiday-card-header"><span class="holiday-type-badge">${p.type}</span><button class="holiday-action-btn" data-remove-plan="${p.id}"><i class="fa-solid fa-trash"></i></button></div><h3>${esc(p.title)}</h3><p class="holiday-name">${esc(p.subtitle || p.city || p.country || "")}</p><div class="holiday-card-footer"><span class="holiday-day-badge"><i class="fa-regular fa-calendar"></i> ${esc(p.date || "Saved")}</span></div></div>`,
        )
        .join("")
    : empty(
        "heart-crack",
        "No Saved Plans Yet",
        "Start exploring and save holidays, events, or long weekends you like!",
      );
}

function bind() {
  document.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-view]");
    if (!nav) return;
    e.preventDefault();
    setView(nav.dataset.view);
  });

  const sectionDefaultViews = {
    Explore: "holidays",
    "Travel Tools": "currency",
    Personal: "my-plans",
  };
  $$(".nav-section-title").forEach((title) => {
    const label = title.textContent.trim();
    const view = sectionDefaultViews[label];
    if (!view) return;
    title.setAttribute("role", "button");
    title.setAttribute("tabindex", "0");
    title.style.cursor = "pointer";
    const go = () => setView(view);
    title.addEventListener("click", go);
    title.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        go();
      }
    });
  });

  window.addEventListener("hashchange", () =>
    setView(location.hash.replace("#", "") || "dashboard"),
  );

  $("#mobile-menu-btn").addEventListener("click", () => toggleSidebar(true));
  $("#sidebar-overlay").addEventListener("click", () => toggleSidebar(false));
  $("#global-country").addEventListener("change", () => {
    state.country = state.countries.find(
      (c) => c.cca2 === $("#global-country").value,
    );
    updateCityOptions();
  });
  $("#global-search-btn").addEventListener("click", () => explore(true));
  $("#clear-selection-btn").addEventListener("click", () =>
    setView("dashboard"),
  );
  $("#convert-btn").addEventListener("click", convertCurrency);
  $("#swap-currencies-btn").addEventListener("click", () => {
    const a = $("#currency-from"),
      b = $("#currency-to"),
      v = a.value;
    a.value = b.value;
    b.value = v;
    convertCurrency();
  });
  $("#clear-all-plans-btn").addEventListener("click", () => {
    state.plans = [];
    savePlans();
    renderPlans();
  });
  $("#start-exploring-btn")?.addEventListener("click", () =>
    setView("dashboard"),
  );
  document.addEventListener("click", (e) => {
    const save = e.target.closest("[data-save]");
    if (save) addPlan(save.dataset.save);
    const rem = e.target.closest("[data-remove-plan]");
    if (rem) {
      state.plans = state.plans.filter(
        (p) => String(p.id) !== rem.dataset.removePlan,
      );
      savePlans();
      renderPlans();
    }
    const target = e.target.closest("[data-view-target]");
    if (target) setView(target.dataset.viewTarget);
  });
  $$(".plan-filter").forEach((b) =>
    b.addEventListener("click", () => {
      $$(".plan-filter").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      renderPlans(b.dataset.filter);
    }),
  );
  $("#modal-close-btn").addEventListener("click", () =>
    $("#modal-overlay").classList.add("hidden"),
  );
}
setInterval(() => {
  $("#current-datetime").textContent = new Date().toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  tickTime();
}, 1000);
document.addEventListener("DOMContentLoaded", () => {
  bind();
  updatePlanBadges();
  initCountries().then(() => {
    const initialView = location.hash.replace("#", "");
    if (initialView) setView(initialView);
  });
});
