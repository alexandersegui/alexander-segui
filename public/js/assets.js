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
  homeVisit: { src: 'https://thumbs.wbm.im/pw/medium/2895e3f14af504df56940bc28550d8ce.jpg', alt: 'Manos de un fisioterapeuta realizando terapia manual sobre el antebrazo de un paciente' },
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
