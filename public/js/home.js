import { towns } from './fixtures.js';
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

// Decorative, non-interactive service-area map.
function drawMap() {
  const mapElement = $('#map');
  if (!window.L) {
    mapElement.textContent = 'Zonas de servicio en la Marina Alta';
    return;
  }
  const map = window.L.map(mapElement, {
    zoomControl: false,
    scrollWheelZoom: false,
    dragging: false,
    touchZoom: false,
    doubleClickZoom: false,
    boxZoom: false,
    keyboard: false,
    attributionControl: true,
  });
  window.L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
    subdomains: 'abcd',
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap &copy; CARTO',
  }).addTo(map);
  const bounds = [];
  towns.forEach((town) => {
    const point = [town.lat, town.lon];
    bounds.push(point);
    window.L.circleMarker(point, {
      radius: 6,
      color: '#ffffff',
      weight: 2,
      fillColor: '#00a99d',
      fillOpacity: 1,
      interactive: false,
    }).addTo(map);
  });
  if (bounds.length) map.fitBounds(bounds, { padding: [28, 28] });
}
drawMap();
