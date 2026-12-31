# Roadmap: Alexander Segui Fisioterapia

Everything runs on Netlify. The only outside service is Meta's official WhatsApp Business Cloud API.

## Decisions needed from the owner

| Decision | Why it matters | Needed for |
|---|---|---|
| **Postal codes for Alcalalí and Llíber** | The brief lists Alcalalí as 03723 and Llíber as 03728. Public sources give **03728 as Alcalalí's main code** (03723 is a secondary one) and **03729 for Llíber**. As the brief stands, most residents of both towns would be turned away. | Milestone 2 |
| Which places count as "Llíber and surrounding areas" | Each town must be listed by name to be validated. Only Llíber is accepted now. | Milestone 2 |
| Real working hours, breaks and buffer between visits | The current ones are samples (Mon to Thu 9:00 to 14:00 and 16:00 to 20:00, Fri 9:00 to 14:00, 15 minute buffer). | Milestone 3 |
| How to connect the existing WhatsApp number | See milestone 6. Nothing is changed on the number without explicit approval. | Milestone 6 |
| Logo, photographs, contact details, biography, registration number | Neutral placeholders are in place. | Any time |
| Legal identity, tax ID and address | Required by the legal pages. | Milestone 8 |

## Milestone 1: visible product (built)

- Home page: town finder with map and price, prices, how a visit works, service areas, about, contact.
- Booking flow at `/reservar`: area check, duration, date, time, details, review.
- Owner's panel at `/admin`: Resumen, Calendario (day, week, month), Solicitudes de cita, Citas confirmadas.
- All data comes from `public/js/fixtures.js`. Nothing is saved.

## Milestone 2: database and secure owner access

- Set up Netlify Database (`netlify database init`), with the full schema and versioned migrations in `netlify/database/migrations/`: customers, appointments, administrators, sessions, availability, blocked periods, service areas, settings, WhatsApp logs, verification codes, consents, audit logs.
- Load the confirmed service areas and prices.
- Block overlapping bookings in the database itself (exclusion constraint on the time range, for pending and confirmed appointments).
- Login page and custom authentication: Argon2id or bcrypt, hashed session tokens, HttpOnly, Secure and SameSite cookies, CSRF protection, rate limiting, expiry, logout.
- One-time setup script for the first administrator and an owner-controlled password reset.
- Protect `/admin` and every private API on the server.

**Done when:** the owner can log in and out, and nobody else can load any private data.

## Milestone 3: real bookings

- Functions for area validation, availability and booking creation. The server recalculates area, price and availability inside a transaction.
- Manual mode (default) and automatic mode, with expiring pending requests.
- Connect the booking flow, dashboard, calendar and requests to the database, with an audit log of status changes.
- Remove the preview notices.

**Done when:** a booking made on the site appears in the panel, and two simultaneous attempts at one slot produce one booking.

## Milestone 4: schedule, prices, areas and settings

- Disponibilidad: working days, hours, breaks, buffers, holidays, days off, blocked slots, with a warning when a change affects existing appointments.
- Precios y desplazamientos, Zonas de servicio and Configuración. Existing appointments keep their agreed price.

## Milestone 5: customer database

- Search, edit, add by hand, appointment history, duplicate detection and merging, deletion or anonymisation.

## Milestone 6: WhatsApp

- **First, settle how the number connects.** Meta offers "coexistence", which keeps the WhatsApp Business app working on the same number. According to third-party guides, onboarding is only possible through a Meta Solution Partner or Tech Provider. Confirm this on Meta's page "Onboard WhatsApp Business app users". If it applies, choose between using a partner for onboarding, moving the number to the API alone (which stops the app on it), or keeping messages manual.
- Submit the Spanish templates for approval: confirmation, reminder, cancellation, rescheduling, rejection and verification code.
- Sending, delivery statuses through a signed webhook, retries, no duplicates, consent and withdrawal, and the WhatsApp screen in the panel.
- Variables: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`.

## Milestone 7: reminders and returning customers

- Scheduled Function for reminders about 24 hours ahead, calculated in Europe/Madrid. One record per appointment and message type prevents duplicates.
- Returning customers: name search that reveals nothing, a hashed one-time code by WhatsApp, limited attempts, then a prefilled form. Manual entry is always available.

## Milestone 8: legal pages and launch

- Aviso legal, política de privacidad and política de cookies, reviewed by the owner or their adviser. Data retention and access, correction and deletion procedures.
- Content Security Policy and framing rules, `.env.example`, backups, WhatsApp and owner guides.
- Full test pass over the brief's customer, area, price, booking, admin and WhatsApp cases.
- Make the project public (it is now private to the Netlify team) and connect the domain.
