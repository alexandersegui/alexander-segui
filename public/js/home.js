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

  // A soft illustrated landscape: coastal plain, foothills and the sea.
  add('path', { d:'M0 0 H760 V520 H0Z', fill:'#00263a' });
  add('path', { d:'M0 70 C105 24 190 58 270 112 S430 138 520 100 S665 88 760 32', fill:'none', stroke:'#17465b', 'stroke-width':2, opacity:.8 });
  add('path', { d:'M0 125 C100 76 185 102 265 155 S430 185 520 145 S665 130 760 78', fill:'none', stroke:'#17465b', 'stroke-width':2', opacity:.65 });
  add('path', { d:'M0 410 C110 360 205 388 290 430 S470 465 560 420 S680 395 760 440', fill:'none', stroke:'#17465b', 'stroke-width':2', opacity:.55 });
  // Low mountain silhouettes inland.
  add('path', { d:'M35 345 L95 275 L130 306 L190 220 L245 290 L292 250 L350 322 L410 282 L470 340 L520 300 L580 355 L650 320 L720 370 L760 350 L760 520 L35 520Z', fill:'#0a3449', opacity:.85 });
  add('path', { d:'M35 345 L95 275 L130 306 L190 220 L245 290 L292 250 L350 322 L410 282 L470 340 L520 300 L580 355 L650 320 L720 370', fill:'none', stroke:'#41677a', 'stroke-width':2, opacity:.75 });
  // Pale coastal water and a clean, recognizable coastline.
  add('path', { d:'M570 0 C548 65 585 105 570 155 C558 198 600 228 620 248 C650 278 690 270 715 300 C735 322 744 345 760 355 L760 0Z', fill:'#123f55' });
  add('path', { d:'M570 0 C548 65 585 105 570 155 C558 198 600 228 620 248 C650 278 690 270 715 300 C735 322 744 345 760 355', fill:'none', stroke:'#7897a8', 'stroke-width':2.5, 'stroke-linecap':'round' });
  add('text', { x:666,y:190,fill:'#9db6c5','font-size':15,'font-weight':600,'text-anchor':'middle', transform:'rotate(18 666 190)' }).textContent='Mar Mediterráneo';
  // Subtle winding roads linking the inland towns to the coast.
  add('path', { d:'M110 410 C180 370 230 355 295 325 S400 285 470 275 S545 250 610 230', fill:'none', stroke:'#54788a', 'stroke-width':2, 'stroke-dasharray':'7 8', opacity:.65 });
  add('path', { d:'M170 180 C235 205 280 230 330 260 S420 300 500 315', fill:'none', stroke:'#54788a', 'stroke-width':1.5, 'stroke-dasharray':'5 9', opacity:.45 });

  const minLon=Math.min(...towns.map(t=>t.lon))-.025, maxLon=Math.max(...towns.map(t=>t.lon))+.025;
  const minLat=Math.min(...towns.map(t=>t.lat))-.018, maxLat=Math.max(...towns.map(t=>t.lat))+.018;
  const project=t=>({x:65+((t.lon-minLon)/(maxLon-minLon))*480,y:95+((maxLat-t.lat)/(maxLat-minLat))*345});
  const offsets={benimeli:[0,-22,'middle'],rafol:[-12,5,'end'],sanet:[12,23,'start'],tormos:[-12,7,'end'],sagra:[-12,5,'end'],denia:[0,28,'middle'],pego:[0,28,'middle'],beniarbeig:[0,-22,'middle'],ondara:[14,5,'start'],pedreguer:[14,5,'start'],benidoleig:[14,5,'start'],orba:[-12,5,'end'],alcalali:[-12,5,'end'],lliber:[14,5,'start']};
  towns.forEach(t=>{
    const p=project(t), [dx,dy,anchor]=offsets[t.id]||[13,5,'start'];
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
