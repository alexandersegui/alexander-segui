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
  // The selected town is also reflected in the finder and map popup.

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

// Real geographic map using OpenStreetMap tiles via Leaflet.
function drawMap() {
  const mapElement = $('#map');
  if (!window.L) {
    mapElement.textContent = 'No se ha podido cargar el mapa. Puedes consultar las localidades y códigos postales en la sección de zonas de servicio.';
    return;
  }
  const map = window.L.map(mapElement, { scrollWheelZoom: false }).setView([38.805, -0.035], 11);
  window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  const bounds = [];
  towns.forEach((town) => {
    const point = [town.lat, town.lon];
    bounds.push(point);
    const marker = window.L.marker(point).addTo(map);
    marker.bindPopup(`<strong>${town.name}</strong><br>Código postal: ${town.postalCode}<br>${town.surcharge ? 'Suplemento de desplazamiento: 10 €' : 'Desplazamiento incluido'}`);
  });
  if (bounds.length) map.fitBounds(bounds, { padding: [24, 24] });
  window.addEventListener('resize', () => map.invalidateSize());
}

// Initialise the decorative service-area map after the page markup is ready.
drawMap();
