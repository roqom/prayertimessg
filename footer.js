const copyrightYear = document.getElementById('copyright-year');
const singaporeYear = new Intl.DateTimeFormat('en-SG', {
  timeZone: 'Asia/Singapore',
  year: 'numeric',
});

function updateCopyrightYear() {
  copyrightYear.textContent = singaporeYear.format(new Date());
}

updateCopyrightYear();
window.addEventListener('pageshow', updateCopyrightYear);

const uptimeLink = document.querySelector('.footer-uptime');
const monitorPaths = {
  website: 'monitors/nQ1ZIfzrQvIfMB-Z',
  api: 'monitors/UVYewStVKRQXLZ0C',
};

function validPercent(value) {
  return Number.isFinite(value) && value >= 0 && value <= 100;
}

async function readMonitor(path, signal) {
  try {
    const response = await fetch('https://thunderclap.app/widgets/' + path + '.json?days=30', {
      signal, cache: 'no-store', credentials: 'omit',
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!['up', 'down', 'checking', 'degraded', 'paused', 'pending'].includes(data?.state)) return null;
    return data;
  } catch {
    return null;
  }
}

// Always use one refresh batch. Missing data cannot prove health or erase a known outage.
function summarizeMonitors(website, api) {
  const states = [website?.state, api?.state];
  let state = 'unknown';
  if (states.includes('down')) state = 'major_outage';
  else if (states.includes('degraded')) state = 'partial_outage';
  else if (states.includes('checking')) state = 'checking';
  else if (states.every(s => s === 'paused')) state = 'paused';
  else if (states.every(s => s === 'up')) state = 'operational';

  const hasUptime = states.every(s => ['up', 'down', 'degraded', 'checking'].includes(s))
    && validPercent(website.uptime) && validPercent(api.uptime);
  return { state, uptime: hasUptime ? (website.uptime + api.uptime) / 2 : null };
}

async function readMonitors() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const [website, api] = await Promise.all([
      readMonitor(monitorPaths.website, controller.signal),
      readMonitor(monitorPaths.api, controller.signal),
    ]);
    return { website, api, overall: summarizeMonitors(website, api) };
  } finally {
    clearTimeout(timeout);
  }
}

const uptimeStates = {
  operational: 'Operational',
  partial_outage: 'Partial outage',
  major_outage: 'Major outage',
  checking: 'Investigating',
  paused: 'Monitoring paused',
  unknown: 'Status unavailable',
};
const preciseUptimeFormat = new Intl.NumberFormat('en-SG', { maximumSignificantDigits: 21, useGrouping: false });
const uptimeRefreshInterval = 60000;
let uptimeRefreshTimer;
let uptimeRequestPending = false;

function formatUptime(uptime) {
  const rounded = uptime.toFixed(2);
  if ((uptime < 100 && rounded === '100.00') || (uptime > 0 && rounded === '0.00')) {
    return preciseUptimeFormat.format(uptime);
  }
  return rounded;
}

function renderFooterUptime({ state, uptime }) {
  const message = uptimeLink.querySelector('.footer-uptime-message');
  const percentage = uptimeLink.querySelector('.footer-uptime-percentage');
  const stateText = uptimeLink.querySelector('.footer-uptime-state');
  const validUptime = validPercent(uptime);
  const value = validUptime ? `${formatUptime(uptime)}%` : '';
  const label = validUptime ? ' uptime over 30 days' : uptimeStates[state];
  const description = validUptime ? `. Current system status: ${uptimeStates[state]}.` : '';

  // Unchanged reads should not produce a new screen-reader announcement.
  if (uptimeLink.dataset.uptimeState === state && percentage.textContent === value &&
      message.textContent === label && stateText.textContent === description) return;

  uptimeLink.dataset.uptimeState = state;
  percentage.textContent = value;
  percentage.hidden = !validUptime;
  message.textContent = label;
  stateText.textContent = description;
}

async function loadFooterUptime() {
  if (uptimeRequestPending) return;
  uptimeRequestPending = true;
  try {
    const { overall } = await readMonitors();
    renderFooterUptime(overall);
  } finally {
    uptimeRequestPending = false;
  }
}

function refreshVisibleUptime() {
  clearTimeout(uptimeRefreshTimer);
  if (document.hidden) return;
  loadFooterUptime();
  uptimeRefreshTimer = setTimeout(refreshVisibleUptime, uptimeRefreshInterval);
}

if (uptimeLink) {
  uptimeLink.querySelector('.footer-uptime-message').textContent = 'Checking system status';
  document.addEventListener('visibilitychange', refreshVisibleUptime);
  refreshVisibleUptime();
}
