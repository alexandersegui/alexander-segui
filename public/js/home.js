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

// Self-contained illustrated map: no third-party tile server or Leaflet timing dependency.
function drawMap() {
  const host = $('#map');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 760 520');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs, parent = svg) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    parent.append(node);
    return node;
  };
  const minLon = Math.min(...towns.map(t => t.lon)) - .025;
  const maxLon = Math.max(...towns.map(t => t.lon)) + .025;
  const minLat = Math.min(...towns.map(t => t.lat)) - .018;
  const maxLat = Math.max(...towns.map(t => t.lat)) + .018;
  const project = (town) => ({
    x: 65 + ((town.lon - minLon) / (maxLon - minLon)) * 630,
    y: 65 + ((maxLat - town.lat) / (maxLat - minLat)) * 390,
  });

  const defs = add('defs', {});
  const gradient = add('linearGradient', { id: 'map-land', x1: '0', y1: '0', x2: '1', y2: '1' }, defs);
  add('stop', { offset: '0%', 'stop-color': '#f4f3e9' }, gradient);
  add('stop', { offset: '100%', 'stop-color': '#e5eee5' }, gradient);
  const sea = add('linearGradient', { id: 'map-sea', x1: '0', y1: '0', x2: '1', y2: '1' }, defs);
  add('stop', { offset: '0%', 'stop-color': '#dcecf0' }, sea);
  add('stop', { offset: '100%', 'stop-color': '#c5e0e7' }, sea);
  add('rect', { width: 760, height: 520, fill: 'url(#map-land)' });
  // Mediterranean coast along the eastern edge.
  add('path', { d: 'M650 -10 C620 70 700 110 665 190 S710 330 665 410 S700 480 675 540 L770 540 L770 -10Z', fill: 'url(#map-sea)' });
  add('path', { d: 'M650 -10 C620 70 700 110 665 190 S710 330 665 410 S700 480 675 540', fill: 'none', stroke: '#9fc8d2', 'stroke-width': 3 });
  // Soft, abstract terrain shapes: no route lines or decorative road network.
  add('path', { d: 'M-30 80 C120 10 220 65 330 25 S520 20 610 75 L610 150 C480 105 360 155 245 125 S70 150 -30 205Z', fill:'#e2eadf', opacity:.72 });
  add('path', { d: 'M-20 390 C110 330 230 385 350 345 S540 335 650 390 L650 540 L-20 540Z', fill:'#dce8dc', opacity:.62 });
  const points = towns.map(project);
  add('text', { x: 690, y: 270, fill:'#6c9aa6', 'font-size':14, 'font-weight':600, 'text-anchor':'middle', transform:'rotate(90 690 270)' }).textContent = 'MAR MEDITERRÁNEO';
  add('text', { x: 40, y: 35, fill:'#758477', 'font-size':13, 'font-weight':700, 'letter-spacing':2 }).textContent = 'MARINA ALTA · ALICANTE';

  towns.forEach((town) => {
    const {x,y}=project(town);
    add('circle', { cx:x, cy:y, r:10, fill:'#ffffff', opacity:.96 });
    add('circle', { cx:x, cy:y, r:5.5, fill:'#315f70', stroke:'#ffffff', 'stroke-width':2 });
    const label=add('text', { x:x+12, y:y-11, fill:'#17384a', 'font-size': town.major ? 16 : 13, 'font-weight': town.major ? 700 : 600, 'paint-order':'stroke', stroke:'#f4f3e9', 'stroke-width':4, 'stroke-linejoin':'round' });
    label.textContent=town.name;
  });
  host.replaceChildren(svg);
}
drawMap();
