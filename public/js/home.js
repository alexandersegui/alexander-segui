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

// Schematic service-area diagram in the brand palette (not a road map).
function drawMap() {
  const host = $('#map');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 760 520');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Esquema de localidades atendidas en la Marina Alta');
  const add = (tag, attrs, parent = svg) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    parent.append(node);
    return node;
  };
  add('path', { d:'M610 0 C575 90 635 135 600 220 S635 360 605 520', fill:'none', stroke:'#5b7f95', 'stroke-width':2, 'stroke-linecap':'round' });
  add('text', { x:685,y:250,fill:'#9db6c5','font-size':15,'font-weight':600,'text-anchor':'middle' }).textContent='Mar Mediterráneo';
  const minLon=Math.min(...towns.map(t=>t.lon))-.025, maxLon=Math.max(...towns.map(t=>t.lon))+.025;
  const minLat=Math.min(...towns.map(t=>t.lat))-.018, maxLat=Math.max(...towns.map(t=>t.lat))+.018;
  const project=t=>({x:70+((t.lon-minLon)/(maxLon-minLon))*500,y:105+((maxLat-t.lat)/(maxLat-minLat))*350});
  const offsets={benimeli:[-8,-28],rafol:[-8,30],sanet:[-8,-28],tormos:[-8,28],sagra:[-8,-27],denia:[18,-16],pego:[18,20]};
  towns.forEach(t=>{
    const p=project(t), [dx,dy]=offsets[t.id]||[14,-12];
    const label=add('g',{});
    add('circle',{cx:p.x,cy:p.y,r:13,fill:'#00263a',stroke:'#9db6c5','stroke-width':2},label);
    add('circle',{cx:p.x,cy:p.y,r:5.5,fill:'#b7cbd6'},label);
    const text=add('text',{x:p.x+dx,y:p.y+dy,fill:'#b7cbd6','font-size':t.major?16:14,'font-weight':t.major?750:650,'paint-order':'stroke',stroke:'#00263a','stroke-width':5,'stroke-linejoin':'round'},label);
    text.textContent=t.name;
  });
  host.replaceChildren(svg);
}


// Render the service-area diagram on the homepage.
drawMap();
