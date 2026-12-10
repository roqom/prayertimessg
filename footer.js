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
const uptimeEndpoint = 'https://thunderclap.app/widgets/monitors/nQ1ZIfzrQvIfMB-Z.json?days=30';
const uptimeMessages = {
  up: 'Operational',
  checking: 'Investigating potential issues',
  degraded: 'Degraded performance',
  down: 'Service disruption',
  paused: 'Monitoring paused',
  pending: 'Awaiting monitoring data',
  unknown: 'View system status',
};
const monitoringStart = Date.parse('2026-12-10');
const dayLength = 24 * 60 * 60 * 1000;
const singaporeDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Singapore' });
const uptimeFormat = new Intl.NumberFormat('en-SG', { maximumSignificantDigits: 21, useGrouping: false });

function isValidUptime(value) {
  return Number.isFinite(value) && value >= 0 && value <= 100;
}

function uptimeHistoryLabel(days) {
  const today = Date.parse(singaporeDate.format(new Date()));
  const recorded = 'recorded uptime';
  if (!Array.isArray(days) || !days.length) return recorded;

  const dailyCoverage = new Map();
  let latestDay = -Infinity;
  for (const day of days) {
    const date = typeof day?.date === 'string' ? Date.parse(day.date) : NaN;
    if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== day.date ||
        date > today || dailyCoverage.has(date)) return recorded;
    dailyCoverage.set(date, isValidUptime(day.uptime));
    latestDay = Math.max(latestDay, date);
  }

  // The provider's latest calendar date can lag Singapore's at midnight.
  if (latestDay < today - dayLength || latestDay < monitoringStart) return recorded;
  const windowStart = latestDay - 29 * dayLength;
  for (let date = Math.max(monitoringStart, windowStart); date <= latestDay; date += dayLength) {
    if (!dailyCoverage.get(date)) return recorded;
  }

  if (windowStart <= monitoringStart) return 'uptime since monitoring began';
  // Allow 30 full elapsed days after the potentially partial first day.
  if (today - monitoringStart >= 31 * dayLength) return 'uptime over 30 days';
  return recorded;
}

async function loadFooterUptime() {
  const message = uptimeLink.querySelector('.footer-uptime-message');
  const percentage = uptimeLink.querySelector('.footer-uptime-percentage');
  message.textContent = 'Checking system status';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(uptimeEndpoint, { signal: controller.signal });
    if (!response.ok) throw new Error('Status request failed');
    const data = await response.json();
    const state = typeof data?.state === 'string' && Object.hasOwn(uptimeMessages, data.state)
      ? data.state
      : 'unknown';

    uptimeLink.dataset.uptimeState = state;
    message.textContent = uptimeMessages[state];
    if (state === 'up' && isValidUptime(data.uptime)) {
      percentage.textContent = `${uptimeFormat.format(data.uptime)}%`;
      message.textContent = ` ${uptimeHistoryLabel(data.days)}`;
      percentage.hidden = false;
    }
  } catch {
    uptimeLink.dataset.uptimeState = 'unknown';
    percentage.hidden = true;
    message.textContent = uptimeMessages.unknown;
  } finally {
    clearTimeout(timeout);
  }
}

if (uptimeLink) loadFooterUptime();
