const API_URL = 'https://api.prayertimes.sg/api/v1/prayer-times';
const SINGAPORE_TIME_ZONE = 'Asia/Singapore';
const singaporeDateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: SINGAPORE_TIME_ZONE,
});
const singaporeWeekdayFormat = new Intl.DateTimeFormat('en-SG', {
  timeZone: SINGAPORE_TIME_ZONE,
  weekday: 'short',
});
const singaporeClockFormat = new Intl.DateTimeFormat('en-SG', {
  timeZone: SINGAPORE_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const PRAYER_ORDER = [
  { key: 'subuh', name: 'Subuh' },
  { key: 'syuruk', name: 'Syuruk' },
  { key: 'zohor', name: 'Zohor' },
  { key: 'asar', name: 'Asar' },
  { key: 'maghrib', name: 'Maghrib' },
  { key: 'isyak', name: 'Isyak' },
];

function singaporeDate(now = new Date()) {
  return singaporeDateFormat.format(now);
}

const singaporeClock = document.getElementById('singapore-clock');
const singaporeClockTime = singaporeClock?.querySelector('time');
const MILLISECONDS_PER_MINUTE = 60_000;
let singaporeClockTimer;

function updateSingaporeClock() {
  if (!singaporeClockTime) return;

  clearTimeout(singaporeClockTimer);
  const now = Date.now();
  const elapsedInMinute = now % MILLISECONDS_PER_MINUTE;
  const minute = new Date(now - elapsedInMinute);
  singaporeClockTime.dateTime = minute.toISOString();
  singaporeClockTime.textContent = singaporeClockFormat.format(minute).toUpperCase();
  singaporeClock.hidden = false;
  updatePrayerHighlight(now);

  singaporeClockTimer = setTimeout(updateSingaporeClock, MILLISECONDS_PER_MINUTE - elapsedInMinute);
}

async function fetchPrayerTimes(date, signal) {
  // Request the Singapore date explicitly so each day has its own cache entry.
  const res = await fetch(`${API_URL}?date=${date}`, { signal, cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const times = data?.times_ampm || data?.times;
  if (data?.date !== date || typeof data.friendly_date !== 'string' || !data.friendly_date ||
      typeof data.hijri_date !== 'string' || !data.hijri_date ||
      !PRAYER_ORDER.every(({ key }) => {
        const time = times?.[key];
        return typeof time === 'string' && /^\d{1,2}:\d{2}(?:\s+(?:AM|PM))?$/i.test(time);
      })) {
    throw new Error(`Invalid prayer times for ${date}`);
  }
  return data;
}

function renderDates(data) {
  const hijriEl = document.getElementById('hijri-date');
  const gregorianEl = document.getElementById('gregorian-date');
  if (hijriEl) hijriEl.textContent = data.hijri_date;
  if (gregorianEl) {
    const timetableDate = new Date(`${data.date}T00:00:00+08:00`);
    const dayName = singaporeWeekdayFormat.format(timetableDate);
    gregorianEl.textContent = `${dayName}, ${data.friendly_date}`;
  }
}

let prayerWindows = [];

function updatePrayerHighlight(now) {
  for (const { item, start, end } of prayerWindows) {
    item.classList.toggle('is-current', now >= start && now < end);
  }
}

function renderPrayerTimes(data) {
  const list = document.getElementById('prayer-times');
  if (!list) return;

  const times = data.times_ampm || data.times;
  const midnight = Date.parse(`${data.date}T00:00:00+08:00`);
  const starts = [];
  list.innerHTML = PRAYER_ORDER.map(({ key, name }) => {
    const time = times[key];
    const [, timeValue, period] = time.match(/^(\d{1,2}:\d{2})\s+(AM|PM)$/i) || [null, time, ''];
    const [hour, minute] = timeValue.split(':').map(Number);
    const hour24 = period ? hour % 12 + (period.toUpperCase() === 'PM' ? 12 : 0) : hour;
    starts.push(midnight + (hour24 * 60 + minute) * MILLISECONDS_PER_MINUTE);
    const timeHtml = period
      ? `<span class="prayer-time-value">${timeValue}</span><span class="prayer-time-period">${period}</span>`
      : `<span class="prayer-time-value">${time}</span>`;

    return `<li class="prayer-item"><span class="prayer-time">${timeHtml}</span><span class="prayer-name">${name}</span></li>`;
  }).join('');
  const nextMidnight = midnight + 24 * 60 * MILLISECONDS_PER_MINUTE;
  prayerWindows = PRAYER_ORDER.map(({ key }, i) => ({
    item: list.children[i],
    start: starts[i],
    end: key === 'syuruk' ? starts[i] + 20 * MILLISECONDS_PER_MINUTE : starts[i + 1] ?? nextMidnight,
  }));
  updatePrayerHighlight(Date.now());
}

function showLoading() {
  prayerWindows = [];
  const hijriEl = document.getElementById('hijri-date');
  const gregorianEl = document.getElementById('gregorian-date');
  const list = document.getElementById('prayer-times');
  if (hijriEl) hijriEl.textContent = 'Loading...';
  if (gregorianEl) gregorianEl.textContent = '';
  if (list) list.innerHTML = '<li class="prayer-item" style="opacity: 0.5;">Loading prayer times...</li>';
}

function showError(message) {
  const hijriEl = document.getElementById('hijri-date');
  const gregorianEl = document.getElementById('gregorian-date');
  const list = document.getElementById('prayer-times');
  if (hijriEl) hijriEl.textContent = 'Unable to load';
  if (gregorianEl) gregorianEl.textContent = message;
  if (list) list.innerHTML = '';
}

let displayedDate;
let pendingRequest;
let midnightTimer;

function getMillisecondsUntilMidnight() {
  const now = new Date();
  // Singapore stays at UTC+8 year-round, so its next midnight is 24 hours later.
  const startOfToday = Date.parse(`${singaporeDate(now)}T00:00:00+08:00`);
  return startOfToday + 24 * 60 * 60 * 1000 - now.getTime();
}

function scheduleMidnightRefresh() {
  clearTimeout(midnightTimer);
  midnightTimer = setTimeout(() => {
    refreshPrayerTimes();
    scheduleMidnightRefresh();
  }, getMillisecondsUntilMidnight());
}

async function refreshPrayerTimes() {
  const date = singaporeDate();
  if (date === displayedDate || date === pendingRequest?.date) return;

  pendingRequest?.controller.abort();
  const controller = new AbortController();
  const request = { date, controller };
  pendingRequest = request;
  displayedDate = undefined;
  showLoading();

  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const data = await fetchPrayerTimes(date, controller.signal);
    if (pendingRequest !== request || date !== singaporeDate()) return;

    renderDates(data);
    renderPrayerTimes(data);
    displayedDate = date;
    document.querySelector('.card .server-hint')?.remove();
  } catch {
    if (pendingRequest !== request || date !== singaporeDate()) return;

    if (window.location.protocol === 'file:') {
      showError('Open via a local server (see below).');
      const card = document.querySelector('.card');
      if (card && !card.querySelector('.server-hint')) {
        const hint = document.createElement('p');
        hint.className = 'server-hint';
        hint.innerHTML = 'Run <code>python3 -m http.server 3000</code> or <code>npx serve</code> in this folder, then open <code>http://localhost:3000</code>';
        card.appendChild(hint);
      }
    } else {
      showError('Check your connection. Retrying automatically.');
    }
  } finally {
    clearTimeout(timeout);
    if (pendingRequest === request) {
      pendingRequest = undefined;
      if (date !== singaporeDate()) refreshPrayerTimes();
    }
  }
}

function resumeHomepage() {
  updateSingaporeClock();
  refreshPrayerTimes();
  scheduleMidnightRefresh();
}

resumeHomepage();

// Check after suspension, history restoration, or reconnecting to the network.
window.addEventListener('pageshow', resumeHomepage);
window.addEventListener('focus', resumeHomepage);
window.addEventListener('online', refreshPrayerTimes);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) resumeHomepage();
});

// Catch a missed timer and retry any timetable that failed to load.
setInterval(refreshPrayerTimes, MILLISECONDS_PER_MINUTE);
