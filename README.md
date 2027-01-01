# Alexander Segui Fisioterapia

Website and booking platform for a home physiotherapy business in the Marina Alta (Alicante). The interface is in Spanish.

| Page | Address |
|---|---|
| Home | `/` |
| Booking flow | `/reservar` |
| Owner's panel | `/admin` |

The screens currently run on sample data and save nothing. [PLAN.md](PLAN.md) lists what comes next and the decisions the owner needs to make.

## Technology

HTML5, CSS3 and JavaScript modules, with no build step or dependencies. Hosted on Netlify. Netlify Functions, Netlify Database and Scheduled Functions arrive with the later milestones.

## Run it locally

```bash
npm install -g netlify-cli
netlify dev
```

## Deploy

```bash
netlify login
netlify link
netlify deploy --prod
```

`netlify.toml` already sets the publish folder, addresses and headers.

## Replace images

1. Put the original file in the matching folder in `public/assets/` (`logo`, `brand`, `photography`, `icons`, `backgrounds`).
2. Set its path in `public/js/assets.js`.

Slots without a file keep a neutral placeholder. The logo has two slots: one for white backgrounds and one for navy.

## Change areas and prices

Until the panel manages them, both are in `public/js/fixtures.js`.

## Font

Onest, self-hosted under the SIL Open Font License (`public/assets/fonts/ONEST-LICENSE.txt`).

## Netlify preview

The `pruebas` branch is configured for branch previews. Its preview URL is `https://pruebas--alexander-segui.netlify.app`.
