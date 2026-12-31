# Notes for agents

Read `PLAN.md` first: it holds the roadmap, the owner's open decisions and the scope of each milestone.

## Hard constraints from the owner

- Everything runs on Netlify. No Supabase, Firebase, external database, auth, email or SMS. The only outside service is Meta's official WhatsApp Business Cloud API.
- Frontend is plain HTML, CSS and JavaScript. Admin auth is custom (Functions and Netlify Database), not Netlify Identity.
- The name is always "Alexander Segui Fisioterapia" (no accent on Segui). Never "AS Physio".
- All interface text is in Spanish. Never invent qualifications, registration numbers, medical claims or contact details, and never redraw the logo.
- "Acceso administrador" stays a small link at the bottom right of the footer.
- Never change or migrate the WhatsApp number without explicit approval.

## Structure

- `public/index.html`: home. Other pages are in `public/pages/`, with clean addresses set in `netlify.toml`.
- `public/js/fixtures.js`: all sample data. Real: areas and prices. Fictional: schedule, clients, appointments.
- `public/js/booking-rules.js`: area check, price and availability, shared by the public site and the panel. Move this logic to the server in milestones 2 and 3; the server is the final authority.
- `public/js/dates.js`: dates are `YYYY-MM-DD` strings and times are minutes since midnight, both in Europe/Madrid. The database stores UTC.
- `public/js/dom.js`: `h()` builds elements and inserts text safely. Use it instead of `innerHTML`.
- `public/js/assets.js`: the only place that names image files.
- `public/js/{home,booking,admin}.js`: one per page. `public/css/base.css` is shared, plus one stylesheet per page.

## Decisions worth knowing

- `index.html` is in `public/`, not the project root, so that source files and docs are never published.
- Brand colours: Pantone 2965 C `#00263a`, 5415 C `#5b7f95`, white. `#5b7f95` is too light for small text on white; use `--slate-text`. Amber and red are for states only.
- Appointments copy their price when created, so later price changes do not alter them.
- Pending and confirmed appointments hold a slot; rejected and cancelled ones release it.
- The panel has no login yet, so it must only show fictional data until milestone 2.
- No Content Security Policy yet (milestone 8). `h()` sets styles through the DOM, so `style-src 'self'` should work.
