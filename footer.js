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
const uptimeEndpoint = 'https://thunderclap.app/widgets/status_pages/Q9PmJWHDwEO-dt8j.json?days=30';
const uptimeStates = {
  operational: 'Operational',
  partial_outage: 'Partial outage',
  major_outage: 'Major outage',
  unknown: 'Unknown',
};
const preciseUptimeFormat = new Intl.NumberFormat('en-SG', { maximumSignificantDigits: 21, useGrouping: false });
const uptimeRefreshInterval = 60000;
let uptimeRefreshTimer;
let uptimeRequestPending = false;

function isValidUptime(value) {
  return Number.isFinite(value) && value >= 0 && value <= 100;
}

function formatUptime(uptime) {
  const rounded = uptime.toFixed(2);
  if ((uptime < 100 && rounded === '100.00') || (uptime > 0 && rounded === '0.00')) {
    return preciseUptimeFormat.format(uptime);
  }
  return rounded;
}

function renderFooterUptime(data) {
  const message = uptimeLink.querySelector('.footer-uptime-message');
  const percentage = uptimeLink.querySelector('.footer-uptime-percentage');
  const stateText = uptimeLink.querySelector('.footer-uptime-state');
  const validUptime = isValidUptime(data?.uptime);
  const state = validUptime && typeof data.state === 'string' && Object.hasOwn(uptimeStates, data.state)
    ? data.state
    : 'unknown';
  const value = validUptime ? `${formatUptime(data.uptime)}%` : '';
  const label = validUptime ? ' uptime over 30 days' : 'Status unavailable';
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
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(uptimeEndpoint, { signal: controller.signal });
    if (!response.ok) throw new Error('Status request failed');
    renderFooterUptime(await response.json());
  } catch {
    renderFooterUptime(null);
  } finally {
    clearTimeout(timeout);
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
