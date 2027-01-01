import { towns, prices } from './fixtures.js';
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

// Illustrated schematic map of the Marina Alta, integrated into the navy hero.
function drawMap() {
  const host = $('#map');
  if (!host) return;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 760 520');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Mapa ilustrado de las localidades atendidas en la Marina Alta');
  const add = (tag, attrs, parent = svg) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    parent.append(node);
    return node;
  };

  // Flat coastal illustration, matching the original dark hero reference.
  add('path', { d:'M0 0 H760 V520 H0Z', fill:'#00263a' });
  // One continuous coastline line; no inset sea panel or rectangular image edge.
  add('path', { d:'M548 -30 C542 8 557 45 568 78 C584 112 565 146 570 184 C574 217 600 239 626 258 C654 278 685 274 710 294 C735 314 748 345 785 370', fill:'none', stroke:'#7897a8', 'stroke-width':2.5, 'stroke-linecap':'round' });
  const seaLabel = add('text', { x:666,y:183,fill:'#9db6c5','font-size':15,'font-weight':600,'text-anchor':'middle' });
  add('tspan', { x:666,dy:0 }, seaLabel).textContent='Mar';
  add('tspan', { x:666,dy:19 }, seaLabel).textContent='Mediterráneo';
  // A few very faint cartographic curves to give the land illustration depth.
  add('path', { d:'M30 118 C155 76 252 92 348 137 S480 164 535 128', fill:'none', stroke:'#16475c', 'stroke-width':2, opacity:.7 });
  add('path', { d:'M20 420 C150 382 260 400 360 438 S480 455 548 418', fill:'none', stroke:'#16475c', 'stroke-width':2, opacity:.55 });
  const minLon=Math.min(...towns.map(t=>t.lon))-.025, maxLon=Math.max(...towns.map(t=>t.lon))+.025;
  const minLat=Math.min(...towns.map(t=>t.lat))-.018, maxLat=Math.max(...towns.map(t=>t.lat))+.018;
  const project=t=>({x:65+((t.lon-minLon)/(maxLon-minLon))*480,y:95+((maxLat-t.lat)/(maxLat-minLat))*345});
  const offsets={benimeli:[0,-22,'middle'],rafol:[-12,5,'end'],sanet:[12,23,'start'],tormos:[-12,7,'end'],sagra:[-12,5,'end'],denia:[0,28,'middle'],pego:[0,28,'middle'],beniarbeig:[0,-22,'middle'],ondara:[22,16,'start'],pedreguer:[14,5,'start'],benidoleig:[14,5,'start'],orba:[-12,5,'end'],alcalali:[-12,5,'end'],lliber:[14,5,'start']};
  towns.forEach(t=>{
    const p=project(t);
    if (t.id === 'ondara') { p.x += 8; p.y += 8; }
    const [dx,dy,anchor]=t.id === 'ondara' ? [14,8,'start'] : (offsets[t.id]||[13,5,'start']);
    const g=add('g',{});
    // A small halo makes each town legible without turning the map into a pin list.
    add('circle',{cx:p.x,cy:p.y,r:t.major?8:5.5,fill:'#b7cbd6',stroke:'#00263a','stroke-width':3},g);
    const label=add('text',{x:p.x+dx,y:p.y+dy,fill:'#d5e1e7','font-size':t.major?15:13,'font-weight':t.major?700:550,'text-anchor':anchor,'paint-order':'stroke',stroke:'#00263a','stroke-width':4,'stroke-linejoin':'round'},g);
    label.textContent=t.name;
  });
  host.replaceChildren(svg);
}

// Render the service-area diagram on the homepage.
drawMap();


// Interactive service-area and price finder.
function initFinder() {
  const postal = $('#finder-postal');
  const townSelect = $('#finder-town');
  const duration = $('#finder-duration');
  const result = $('#finder-result');
  if (!postal || !townSelect || !duration || !result) return;

  const postalCodes = [...new Set(towns.map((town) => town.postalCode))].sort();
  postalCodes.forEach((code) => {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = code;
    postal.append(option);
  });
  towns.forEach((town) => {
    const option = document.createElement('option');
    option.value = town.id;
    option.textContent = town.name;
    townSelect.append(option);
  });

  const bookingLink = $('#finder-booking');

  function showPrice(town) {
    if (!town) {
      result.innerHTML = '<span>Selecciona tu zona para consultar el precio.</span>';
      bookingLink.hidden = true;
      return;
    }
    bookingLink.href = `/reservar?postal=${encodeURIComponent(town.postalCode)}&locality=${encodeURIComponent(town.name)}&duration=${encodeURIComponent(duration.value)}`;
    bookingLink.hidden = false;
    const base = prices[Number(duration.value)];
    const total = base + town.surcharge;
    const surchargeText = town.surcharge
      ? `La población tiene un suplemento de ${town.surcharge} € por desplazamiento.`
      : 'Esta población no tiene suplemento por desplazamiento.';
    const breakdown = town.surcharge
      ? `${base} € sesión + ${town.surcharge} € desplazamiento`
      : 'Desplazamiento incluido en el precio';
    result.innerHTML = `<span>Precio para ${town.name} · ${duration.value} minutos</span><strong>${total} €</strong><small>${breakdown}</small><small>${surchargeText}</small>`;
  }

  postal.addEventListener('change', () => {
    const town = towns.find((item) => item.postalCode === postal.value);
    townSelect.value = town?.id || '';
    showPrice(town);
  });
  townSelect.addEventListener('change', () => {
    const town = towns.find((item) => item.id === townSelect.value);
    postal.value = town?.postalCode || '';
    showPrice(town);
  });
  duration.addEventListener('change', () => {
    const town = towns.find((item) => item.id === townSelect.value);
    showPrice(town);
  });
}
initFinder();
