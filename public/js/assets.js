// ---------------------------------------------------------------------------
// BRAND ASSETS. Official files supplied by Alexander Segui Fisioterapia.
// ---------------------------------------------------------------------------
import { $$ } from './dom.js';

export const assets = {
  // Official compact horizontal logo for light backgrounds.
  logo: { src: '/assets/logo/logo-horizontal.png.PNG', alt: 'Alexander Segui Fisioterapia' },
  // Reuse the horizontal logo; CSS removes its white canvas on dark backgrounds.
  logoLight: { src: '/assets/logo/logo-horizontal.png.PNG', alt: 'Alexander Segui Fisioterapia' },
  // Reserved photography slots.
  portrait: { src: null, alt: 'Alexander Segui, fisioterapeuta' },
  homeVisit: { src: '/assets/photography/tratamiento-antebrazo-byn.png.PNG', alt: 'Tratamiento manual de fisioterapia en el antebrazo de un paciente' },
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
