const API_URL = 'https://api.prayertimes.sg/api/v1/prayer-times/today';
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

  singaporeClockTimer = setTimeout(updateSingaporeClock, MILLISECONDS_PER_MINUTE - elapsedInMinute);
}

async function fetchPrayerTimes(date, forceRefresh) {
  // Normal load: use cache for fast repeat visits throughout the day
  // Date-change refresh: add date parameter to bypass Firefox cache at midnight
  // Uses daily cache-bust (same URL all day) instead of timestamp for better caching
  const url = forceRefresh ? `${API_URL}?d=${date}` : API_URL;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function renderDates(data) {
  const hijriEl = document.getElementById('hijri-date');
  const gregorianEl = document.getElementById('gregorian-date');
  if (hijriEl) hijriEl.textContent = data.hijri_date;
  if (gregorianEl) {
    const timetableDate = data.date ? new Date(`${data.date}T00:00:00+08:00`) : new Date();
    const dayName = singaporeWeekdayFormat.format(timetableDate);
    gregorianEl.textContent = `${dayName}, ${data.friendly_date}`;
  }
}

function renderPrayerTimes(data) {
  const list = document.getElementById('prayer-times');
  if (!list) return;

  const times = data.times_ampm || data.times;
  list.innerHTML = PRAYER_ORDER.map(({ key, name }) => {
    const time = times[key];
    if (!time) return '';

    const [, timeValue, period] = time.match(/^(\d{1,2}:\d{2})\s+(AM|PM)$/i) || [null, time, ''];
    const timeHtml = period
      ? `<span class="prayer-time-value">${timeValue}</span><span class="prayer-time-period">${period}</span>`
      : `<span class="prayer-time-value">${time}</span>`;

    return `<li class="prayer-item"><span class="prayer-time">${timeHtml}</span><span class="prayer-name">${name}</span></li>`;
  }).join('');
}

function showLoading() {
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

let lastRequestedDate;

function hasDateChanged() {
  return singaporeDate() !== lastRequestedDate;
}

function getMillisecondsUntilMidnight() {
  const now = new Date();
  // Singapore stays at UTC+8 year-round, so its next midnight is 24 hours later.
  const startOfToday = Date.parse(`${singaporeDate(now)}T00:00:00+08:00`);
  return startOfToday + 24 * 60 * 60 * 1000 - now.getTime();
}

function scheduleMidnightRefresh() {
  const msUntilMidnight = getMillisecondsUntilMidnight();
  setTimeout(() => {
    if (hasDateChanged()) init(true);
    scheduleMidnightRefresh(); // Schedule next refresh
  }, msUntilMidnight);
}

// Periodic date check - works even in background tabs
function startDateCheckInterval() {
  setInterval(() => {
    if (hasDateChanged()) {
      init(true); // Force refresh when date changed (cache-busting for Firefox)
    }
  }, 60000); // Check every minute
}

async function init(forceRefresh = false) {
  const requestedDate = singaporeDate();
  lastRequestedDate = requestedDate;
  showLoading();
  try {
    const data = await fetchPrayerTimes(requestedDate, forceRefresh);
    if (requestedDate !== lastRequestedDate) return;
    renderDates(data);
    renderPrayerTimes(data);
  } catch {
    if (requestedDate !== lastRequestedDate) return;
    const msg = window.location.protocol === 'file:'
      ? 'Open via a local server (see below), not as a file.'
      : 'Check your connection and refresh.';
    showError(msg);
    
    const card = document.querySelector('.card');
    if (card && !card.querySelector('.server-hint')) {
      const hint = document.createElement('p');
      hint.className = 'server-hint';
      hint.innerHTML = 'Run <code>python3 -m http.server 3000</code> or <code>npx serve</code> in this folder, then open <code>http://localhost:3000</code>';
      card.appendChild(hint);
    }
  }
}

// Initial load
updateSingaporeClock();
window.addEventListener('pageshow', updateSingaporeClock);
init();

// Schedule midnight refresh (for active tabs)
scheduleMidnightRefresh();

// Periodic date check (works even in background tabs)
startDateCheckInterval();

// Track last time tab was visible (for detecting long absences)
let lastVisibleTime = Date.now();

// Refresh when page becomes visible (more aggressive for mobile reliability)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    updateSingaporeClock();
    const timeSinceLastVisible = Date.now() - lastVisibleTime;
    
    // Refresh if: away for more than 5 minutes OR date changed
    // This catches mobile tab restore and bfcache edge cases
    if (timeSinceLastVisible > 300000 || hasDateChanged()) {
      init(true); // Force refresh with cache-busting
    }
    
    lastVisibleTime = Date.now();
  }
});
