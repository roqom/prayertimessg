const https = require('https');
const fs = require('fs');
const path = require('path');
const { buildBlog } = require('./build-blog');

const API_URL = 'https://api.prayertimes.sg/api/v1/prayer-times/today';
const OUTPUT_DIRECTORY = path.join(__dirname, 'dist');
const FALLBACK_DESCRIPTION = 'See daily Singapore prayer times based on the MUIS prayer timetable.';
const PUBLIC_FILES = [
  'about.html', 'health.html', 'styles.css', 'script.js', 'footer.js', 'blog-filter.js',
  'favicon.ico', 'favicon.svg', 'favicon-96x96.png', 'apple-touch-icon.png',
  'site.webmanifest', 'web-app-manifest-192x192.png', 'web-app-manifest-512x512.png', 'fonts',
  'assets', '2027',
];

const PRAYER_ORDER = [
  { key: 'subuh',   name: 'Subuh'   },
  { key: 'syuruk',  name: 'Syuruk'  },
  { key: 'zohor',   name: 'Zohor'   },
  { key: 'asar',    name: 'Asar'    },
  { key: 'maghrib', name: 'Maghrib' },
  { key: 'isyak',   name: 'Isyak'   },
];

function fetchJSON(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { signal: AbortSignal.timeout(10000) }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('error', reject);
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(error);
        }
      });
    }).on('error', reject);
  });
}

function buildMetaDescription(data, formattedDate) {
  const times = data.times_ampm || data.times;
  const timeParts = PRAYER_ORDER.map(({ key, name }) => `${name}. ${times[key]}`).join(' ; ');
  return `${formattedDate} - ${data.hijri_date} ; ${timeParts}.`;
}

function buildFallbackItems(data) {
  const times = data.times_ampm || data.times;
  return PRAYER_ORDER.map(({ key, name }) => `        <li class="prayer-item">
          <span class="prayer-time">${times[key]}</span>
          <span class="prayer-name">${name}</span>
        </li>`).join('\n');
}

function renderHomepage(html, data) {
  const formattedDate = data
    ? `${new Date(`${data.date}T00:00:00Z`).toLocaleDateString('en-SG', { weekday: 'short', timeZone: 'Asia/Singapore' })}, ${data.friendly_date}`
    : '';
  const metaDesc = data ? buildMetaDescription(data, formattedDate) : FALLBACK_DESCRIPTION;
  const items = data ? buildFallbackItems(data) : '        <li class="prayer-item">Prayer times are currently unavailable.</li>';

  return html.replace(
    /<meta name="description" content="[^"]*">/,
    `<meta name="description" content="${metaDesc}">`
  ).replace(
    /("description":\s*")[^"]*(")/,
    `$1${metaDesc}$2`
  ).replace(
    /(<p id="hijri-date" class="date-line">)[^<]*(<\/p>)/,
    `$1${data?.hijri_date || ''}$2`
  ).replace(
    /(<p id="gregorian-date" class="date-line">)[^<]*(<\/p>)/,
    `$1${formattedDate}$2`
  ).replace(
    /(<ul id="prayer-times"[^>]*>)([\s\S]*?)(<\/ul>)/,
    `$1\n${items}\n      $3`
  );
}

async function fetchHomepageData() {
  if (process.argv.includes('--offline')) return null;

  try {
    const data = await fetchJSON(API_URL);
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Singapore' }).format(new Date());
    const times = data.times_ampm || data.times;
    if (data.date !== today || !data.friendly_date || !data.hijri_date ||
        !PRAYER_ORDER.every(({ key }) => /^\d{1,2}:\d{2}(?: [AP]M)?$/.test(times?.[key]))) {
      throw new Error(`Missing or invalid prayer times for ${today}`);
    }
    return data;
  } catch (error) {
    console.warn(`Building without static prayer times: ${error.message}`);
    return null;
  }
}

async function main() {
  const homepage = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  fs.rmSync(OUTPUT_DIRECTORY, { recursive: true, force: true });
  fs.mkdirSync(OUTPUT_DIRECTORY);
  for (const file of PUBLIC_FILES) {
    fs.cpSync(path.join(__dirname, file), path.join(OUTPUT_DIRECTORY, file), { recursive: true });
  }
  buildBlog(OUTPUT_DIRECTORY);

  const data = await fetchHomepageData();
  fs.writeFileSync(path.join(OUTPUT_DIRECTORY, 'index.html'), renderHomepage(homepage, data));
  console.log(`Built site in ${path.relative(__dirname, OUTPUT_DIRECTORY)}.`);
}

main().catch(err => {
  console.error('Build failed:', err.message);
  process.exit(1);
});
