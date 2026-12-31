import { serviceAreas, towns, prices, OUT_OF_AREA_MESSAGE } from './fixtures.js';
import { quote, money } from './booking-rules.js';
import { h, $, $$ } from './dom.js';
import { applyAssets } from './assets.js';

applyAssets();

// Mobile menu
const menuButton = $('.menu-button');
const menu = $('#menu');
function setMenu(open) {
  menu.classList.toggle('is-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
}
menuButton.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
menu.addEventListener('click', (e) => e.target.closest('a') && setMenu(false));

// Town finder
const select = $('#town');
select.append(...towns.map((t) => h('option', { value: t.id }, t.name)), h('option', { value: 'otra' }, 'Otra localidad'));

function choose(id) {
  const town = towns.find((t) => t.id === id);
  const cta = $('#hero-cta');
  const result = $('#finder-result');
  select.value = id;
  cta.hidden = id === 'otra';
  cta.href = town ? `/reservar?localidad=${town.id}` : '/reservar';
  $$('.town').forEach((g) => g.classList.toggle('is-active', g.dataset.town === id));

  if (id === 'otra') {
    result.replaceChildren(h('p', null, OUT_OF_AREA_MESSAGE));
    return;
  }
  const amount = (minutes) => (town ? quote(town, minutes).total : prices[minutes]);
  const note = !town
    ? 'Dénia y Pego: 10 € más por desplazamiento.'
    : town.surcharge
      ? `Incluye ${money(town.surcharge)} de desplazamiento a ${town.name}.`
      : `Desplazamiento a ${town.name} incluido.`;
  result.replaceChildren(
    h('div', { class: 'finder-prices' }, [30, 60].map((m) =>
      h('div', null, h('strong', null, money(amount(m))), h('span', null, `${m} min`)))),
    h('p', { class: 'finder-note' }, note),
  );
}

// Map
const SVG = 'http://www.w3.org/2000/svg';
function s(tag, attrs, ...children) {
  const el = document.createElementNS(SVG, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  el.append(...children);
  return el;
}
// The coastline runs past the drawing so the sea reaches the edges of the hero.
const COAST =
  'M-300,-520 L126,-191 C210,-130 300,-70 345,-40 C362,-16 376,-2 397,8 S455,32 495,46 S585,66 640,76 S690,100 760,150 C800,180 835,180 832,196 C828,215 800,215 802,240 C806,300 880,380 921,431 C900,480 800,560 760,700';

function drawMap() {
  const map = $('#map');
  map.append(
    s('path', { class: 'map-sea', d: `${COAST} L2400,700 L2400,-600 L-300,-600 Z` }),
    s('path', { class: 'map-coast', d: COAST }),
    s('text', { class: 'map-sea-label', x: 560, y: 22 }, 'Mar Mediterráneo'),
  );
  towns.forEach((town, i) => {
    const x = (town.lon + 0.125) * 2462 + 40;
    const y = (38.86 - town.lat) * 3160 + 30;
    const [dx, dy, anchor] = town.label;
    const g = s(
      'g',
      { class: `town${town.major ? ' is-major' : ''}`, 'data-town': town.id, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` },
      s('circle', { class: 'hit', r: 18 }),
      s('circle', { class: 'dot', r: 5 }),
      s('path', { class: 'house', d: 'M0,-14 L13,-3 H9 V10 H-9 V-3 H-13 Z' }),
      s('text', { x: dx, y: dy, 'text-anchor': anchor }, town.name),
    );
    if (town.surcharge) g.append(s('circle', { class: 'ring', r: 10 }));
    g.style.animationDelay = `${i * 45}ms`;
    g.addEventListener('click', () => choose(town.id));
    map.append(g);
  });
}

// Prices and zones
function renderPrices() {
  const surcharged = towns.filter((t) => t.surcharge);
  const row = (name, note, town) =>
    h('tr', null,
      h('th', { scope: 'row' }, name, h('small', null, note)),
      [30, 60].map((m) => h('td', null, money(quote(town, m).total))));
  $('#price-rows').append(
    row('Zonas habituales', 'Desplazamiento incluido', { surcharge: 0 }),
    ...surcharged.map((t) => row(t.name, `Incluye ${money(t.surcharge)} de desplazamiento`, t)),
  );
}

function renderZones() {
  const group = (title, note, areas) =>
    h('div', null,
      h('h3', null, title, ' ', h('span', null, note)),
      h('ul', null, areas.map((a) => h('li', null, h('span', null, a.postalCode), h('div', null, a.towns.map((t) => t.name).join(', '))))));
  $('#zones').append(
    group('Zonas habituales', 'sin coste de desplazamiento', serviceAreas.filter((a) => !a.surcharge)),
    group('Dénia y Pego', 'con 10 € de desplazamiento', serviceAreas.filter((a) => a.surcharge)),
  );
}

drawMap();
renderPrices();
renderZones();
choose('');
select.addEventListener('change', () => choose(select.value));
