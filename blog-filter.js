const filters = document.querySelector('.blog-filters');
const filterButtons = [...filters.querySelectorAll('button')];
const postItems = [...document.querySelectorAll('#blog-posts > li')];
const emptyMessage = document.getElementById('blog-empty');

function applyFilter() {
  const requestedTag = new URLSearchParams(window.location.search).get('tag');
  const activeButton = filterButtons.find(button => button.dataset.tag === requestedTag) || filterButtons[0];
  const tag = activeButton.dataset.tag;

  for (const button of filterButtons) {
    button.setAttribute('aria-pressed', String(button === activeButton));
  }
  for (const post of postItems) {
    post.hidden = tag !== 'all' && !post.dataset.tags.split(' ').includes(tag);
  }

  emptyMessage.hidden = postItems.some(post => !post.hidden);
  emptyMessage.textContent = tag === 'all' ? 'No posts yet.' : `No posts tagged ${activeButton.textContent} yet.`;
}

for (const button of filterButtons) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    const url = new URL(window.location.href);
    const tag = button.dataset.tag;
    if (tag === 'all') {
      url.searchParams.delete('tag');
    } else {
      url.searchParams.set('tag', tag);
    }
    window.history.pushState(null, '', url);
    applyFilter();
  });
}

window.addEventListener('popstate', applyFilter);
applyFilter();
filters.hidden = false;
