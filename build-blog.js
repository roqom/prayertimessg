const fs = require('node:fs');
const path = require('node:path');

const SITE_URL = 'https://www.prayertimes.sg';
const BLOG_PATH = '/blog/';
const DESCRIPTION = 'New features, updates, and notes on building PrayerTimesSG.';
const TAGS = { prayertimessg: '#PrayerTimesSG', display: '#Display', notes: '#Notes' };
const WEB_LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
const DATE_FORMAT = new Intl.DateTimeFormat('en-SG', {
  dateStyle: 'long',
  timeZone: 'Asia/Singapore',
});

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, character => entities[character]);
}

function renderInline(text) {
  return escapeHtml(text)
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?]|$)/g, '$1<em>$2</em>')
    .replace(WEB_LINK, '<a href="$2">$1</a>');
}

function readPost(directory, filename) {
  const source = fs.readFileSync(path.join(directory, filename), 'utf8').replace(/\r\n/g, '\n');
  const match = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const slug = path.basename(filename, '.md');
  if (!match || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug === 'index') {
    throw new Error(`${filename}: expected a URL-safe filename and post metadata between --- lines`);
  }

  const [, frontMatter, body] = match;
  const title = frontMatter.match(/^title:[ \t]*(.+)$/m)?.[1].trim();
  const date = frontMatter.match(/^date:[ \t]*(\d{4}-\d{2}-\d{2})[ \t]*$/m)?.[1];
  const dateValue = new Date(`${date}T00:00:00Z`);
  if (!title || Number.isNaN(dateValue.valueOf()) ||
      dateValue.toISOString().slice(0, 10) !== date || !body.trim()) {
    throw new Error(`${filename}: expected a title, a valid YYYY-MM-DD date, and a post body`);
  }

  const tags = frontMatter.match(/^tags:[ \t]*\[([^\n]*)\][ \t]*$/m)?.[1].split(',').map(tag => tag.trim());
  if (!tags?.length || tags.some(tag => !Object.hasOwn(TAGS, tag)) || new Set(tags).size !== tags.length) {
    throw new Error(`${filename}: expected unique tags from ${Object.keys(TAGS).join(', ')}`);
  }

  return { slug, url: `${BLOG_PATH}${slug}/`, title, date, dateLabel: DATE_FORMAT.format(dateValue), tags, body: body.trim() };
}

function metadata(post, linkedTags = false) {
  const tags = post.tags.map(tag => linkedTags
    ? `<a class="blog-tag" data-tag="${tag}" href="${BLOG_PATH}?tag=${tag}">${TAGS[tag]}</a>`
    : `<span class="blog-tag" data-tag="${tag}">${TAGS[tag]}</span>`).join('');
  return `<p class="blog-meta"><time datetime="${post.date}">${post.dateLabel}</time>${tags}</p>`;
}

function renderBody(body) {
  return body.split(/\n[ \t]*\n/).map(block => {
    const heading = block.match(/^(#{2,3}) +([^\n]+)$/);
    if (heading) {
      const level = heading[1].length;
      return `<h${level}>${renderInline(heading[2])}</h${level}>`;
    }
    const lines = block.split('\n');
    if (lines.every(line => line.startsWith('- '))) {
      const items = lines.map(line => `  <li>${renderInline(line.slice(2))}</li>`);
      return `<ul class="content-text">\n${items.join('\n')}\n</ul>`;
    }
    return `<p class="content-text">${renderInline(block)}</p>`;
  }).join('\n');
}

function buildBlog(outputDirectory) {
  const sourceDirectory = path.join(__dirname, 'content', 'blog');
  const outputBlog = path.join(outputDirectory, 'blog');
  const template = fs.readFileSync(path.join(__dirname, 'blog-template.html'), 'utf8');
  const posts = fs.readdirSync(sourceDirectory)
    .filter(filename => filename.endsWith('.md'))
    .map(filename => readPost(sourceDirectory, filename))
    .sort((first, second) => second.date.localeCompare(first.date) || first.slug.localeCompare(second.slug));

  function writePage(directory, { title, description, url, content, index = false }) {
    fs.mkdirSync(directory, { recursive: true });
    const fields = {
      title: escapeHtml(`${title} | PrayerTimesSG`),
      description: escapeHtml(description),
      canonical: `${SITE_URL}${url}`,
      script: index ? '<script src="/blog-filter.js" defer></script>' : '',
      blogCurrent: index ? ' aria-current="page"' : '',
      content,
    };
    const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => fields[key]);
    fs.writeFileSync(path.join(directory, 'index.html'), html);
  }

  const filterButtons = Object.entries({ all: 'All', ...TAGS }).map(([tag, label]) =>
    `<button class="blog-tag" type="button" data-tag="${tag}" aria-pressed="${tag === 'all'}" aria-controls="blog-posts">${label}</button>`).join('\n');
  const postItems = posts.map(post => `
      <li data-tags="${post.tags.join(' ')}">
        <h2 class="blog-post-title"><a href="${post.url}">${escapeHtml(post.title)}</a></h2>
        ${metadata(post)}
      </li>`).join('');

  writePage(outputBlog, {
    title: 'Blog',
    description: DESCRIPTION,
    url: BLOG_PATH,
    index: true,
    content: `<h1 class="content-heading">Blog</h1>
    <p class="content-text">${DESCRIPTION}</p>
    <div class="blog-filters" role="group" aria-label="Filter posts by tag" hidden>
      ${filterButtons}
    </div>
    <ul id="blog-posts" class="blog-posts">${postItems}
    </ul>
    <p id="blog-empty" class="content-text" role="status"${posts.length ? ' hidden' : ''}>No posts yet.</p>`,
  });

  for (const post of posts) {
    writePage(path.join(outputBlog, post.slug), {
      title: post.title,
      description: post.body.split(/\n[ \t]*\n/, 1)[0].replace(WEB_LINK, '$1').replace(/\s+/g, ' ').slice(0, 160),
      url: post.url,
      content: `<article class="blog-article">
      <h1 class="content-heading">${escapeHtml(post.title)}</h1>
      ${metadata(post, true)}
      ${renderBody(post.body)}
    </article>
    <p class="blog-back"><a href="${BLOG_PATH}">← Back to blog</a></p>`,
    });
  }

  const sitemap = fs.readFileSync(path.join(__dirname, 'sitemap.xml'), 'utf8');
  const blogUrls = [BLOG_PATH, ...posts.map(post => post.url)];
  const entries = blogUrls.map(url => `  <url><loc>${SITE_URL}${url}</loc></url>`).join('\n');
  fs.writeFileSync(path.join(outputDirectory, 'sitemap.xml'), sitemap.replace('</urlset>', `${entries}\n</urlset>`));
  console.log(`Built blog index and ${posts.length} post(s).`);
}

module.exports = { buildBlog };
