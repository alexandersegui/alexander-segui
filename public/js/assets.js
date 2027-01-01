// ---------------------------------------------------------------------------
// BRAND ASSETS. Official files supplied by Alexander Segui Fisioterapia.
// ---------------------------------------------------------------------------
import { $$ } from './dom.js';

export const assets = {
  // Official compact horizontal logo for light backgrounds.
  logo: { src: '/assets/logo/logo-horizontal.png.PNG', alt: 'Alexander Segui Fisioterapia' },
  // Keep text treatment on dark backgrounds until a transparent light logo exists.
  logoLight: { src: null, alt: 'Alexander Segui Fisioterapia' },
  // Reserved photography slots.
  portrait: { src: null, alt: 'Alexander Segui, fisioterapeuta' },
  homeVisit: { src: 'https://images.pexels.com/photos/31234755/pexels-photo-31234755.jpeg?auto=compress&cs=tinysrgb&w=1400', alt: 'Fisioterapeuta guiando un ejercicio de movilidad con una paciente en un espacio luminoso y de tonos neutros' },
};

export function applyAssets() {
  for (const slot of $$('[data-asset]')) {
    const asset = assets[slot.dataset.asset];
    if (!asset || !asset.src) continue;
    const img = document.createElement('img');
    img.src = asset.src;
    img.alt = asset.alt;
    slot.classList.add('has-image');
    slot.replaceChildren(img);
  }
}
