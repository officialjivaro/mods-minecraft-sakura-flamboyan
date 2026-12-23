const fragment = () => {
  try { return decodeURIComponent(location.hash.slice(1)); }
  catch { return ''; }
};

if (globalThis.legacyIds?.includes(fragment())) {
  location.replace('catalog.html#' + fragment());
}

const filterBar = document.querySelector('[data-filter-group]');
if (filterBar) {
  const cards = [...document.querySelectorAll('[data-results] article')];
  const search = filterBar.querySelector('[data-search-input]');
  const buttons = [...filterBar.querySelectorAll('[data-filter]')];
  const empty = document.querySelector('[data-empty]');
  let filter = 'All';
  function update() {
    const query = search?.value.trim().toLowerCase() || '';
    buttons.forEach(button => button.setAttribute('aria-pressed', button.dataset.filter === filter));
    for (const card of cards) {
      card.hidden = (filter !== 'All' && filter !== card.dataset[filterBar.dataset.filterGroup])
        || !card.dataset.search.includes(query);
    }
    if (empty) empty.hidden = cards.some(card => !card.hidden);
  }
  filterBar.addEventListener('click', event => {
    const choice = event.target.closest('[data-filter]');
    if (!choice) return;
    filter = choice.dataset.filter;
    update();
  });
  search?.addEventListener('input', update);
  window.addEventListener('hashchange', () => {
    if (!cards.some(card => card.id === fragment())) return;
    filter = 'All';
    if (search) search.value = '';
    update();
    document.getElementById(fragment())?.scrollIntoView();
  });
}

for (const build of document.querySelectorAll('[data-build]')) {
  build.addEventListener('click', event => {
    const choice = event.target.closest('[data-layer]');
    if (!choice) return;
    build.querySelectorAll('[data-layer]').forEach(button => button.setAttribute('aria-pressed', button === choice));
    build.querySelectorAll('[data-layer-copy]').forEach(panel => panel.hidden = panel.dataset.layerCopy !== choice.dataset.layer);
  });
}

const map = document.querySelector('.map');
if (map) {
  const pins = [...map.querySelectorAll('[data-stop]')];
  function selectStop(id) {
    if (!pins.some(pin => pin.dataset.stop === id)) return;
    pins.forEach(pin => pin.setAttribute('aria-pressed',pin.dataset.stop === id));
    document.querySelectorAll('[data-stop-card]').forEach(card => card.hidden = card.dataset.stopCard !== id);
  }
  map.addEventListener('click', event => {
    const pin = event.target.closest('[data-stop]');
    if (!pin) return;
    history.replaceState(null, '', '#' + pin.dataset.stop);
    selectStop(pin.dataset.stop);
  });
  selectStop(fragment());
  window.addEventListener('hashchange', () => selectStop(fragment() || 'roads'));
}
