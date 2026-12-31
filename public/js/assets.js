// ---------------------------------------------------------------------------
// BRAND ASSETS. The only place that names image files.
// 1. Put the original file in public/assets/<folder>/
// 2. Set `src` below, e.g. src: '/assets/logo/logo.svg'
// While `src` is null the page keeps its neutral placeholder.
// ---------------------------------------------------------------------------
import { $$ } from './dom.js';

export const assets = {
  // Shown on white (header)
  logo: { src: null, alt: 'Alexander Segui Fisioterapia' },
  // Shown on navy (footer and owner's panel)
  logoLight: { src: null, alt: 'Alexander Segui Fisioterapia' },
  portrait: { src: null, alt: 'Alexander Segui, fisioterapeuta' },
  homeVisit: { src: null, alt: 'Sesión de fisioterapia a domicilio' },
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
