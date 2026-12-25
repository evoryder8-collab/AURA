# AURA

AURA connects what a massage client feels between appointments, what their therapist needs to know before they arrive, what happens at the table, and what deserves professional review afterwards. It serves independent massage therapists, small practices with several therapists, and their clients, in one React application with a therapist portal and a client portal.

> **Synthetic-data test build:** this repository is not approved for real client or health data. Outside an explicitly approved production configuration, the interface displays `Demo with fictional data` and uses clearly fictional records.

Published demo: [https://evoryder8-collab.github.io/AURA/](https://evoryder8-collab.github.io/AURA/)

This is an implementation repository, not a pricing, marketing, billing, investor, legal-contract, shared multi-tenant, or separate-frontend project.

## The story the product is built around

A client sees Pratana for shoulder discomfort. Seven days later, at home, turning to look behind the car still hurts. They open AURA, tap their left shoulder, score it 7/10 and add a sentence. They already have a session with Wassana tomorrow, so Wassana sees what they reported, when, and what changed before they walk in. At arrival they only confirm it ("Still accurate") or update it, and add anything new. Session Mode then shows the confirmed points on a lit 3D body aligned to the real table, beside a countdown readable from across the room. If the issue persists, the same history becomes a consented, illustrated PDF for a doctor.

## Demo identities

Everything below is fictional and stays in your browser (IndexedDB); nothing is sent anywhere.

| Role | Name | Age | Username | Password |
| --- | --- | --- | --- | --- |
| Therapist (practice lead) | Pratana Halstrick | 35 | `pratana` | any 8+ characters |
| Therapist | Wassana Schlaepfer | 55 | `wassana` | any 8+ characters |
| Client | Mira Ellison | 34 | `mira` | any 8+ characters |
| Client | Noa Lindqvist | 39 | `noa` | any 8+ characters |
| Client | Sage Okafor | 47 | `sage` | any 8+ characters |

Ages are as of December 2026 and follow the dates of birth in `src/data/demo/people.ts`. The other fictional clients fill the practice, about 25 for each therapist with four seeing both. The sign-in page offers the eight with a story by name; everyone else signs in by typing theirs, with the first name as username:

| Client | Age | Therapist | Story |
| --- | --- | --- | --- |
| Noa Lindqvist | 39 | Pratana | Lower back, 7 to 2 over ten weeks and eight visits, with one flare-up in the middle; forward bend 28° to 55° |
| Mira Ellison | 34 | Both | Left shoulder, 5 or 6 at each of six visits: *consider review* |
| Sage Okafor | 47 | Wassana | Right hip, a modest change from 5 to 3 |
| Theo Brandvold | 38 | Pratana | Neck and head after desk work, 5 to 1, goal reached |
| Elias Vargasson | 31 | Wassana | Runner, right calf, 6 to 3; nothing recorded for over a week before his next visit |
| Lena Hofmeyr | 42 | Both | Both shoulder blades, up and down, higher since the last visit |
| Amina Rahimzade | 36 | Wassana | Feet and calves after long shifts, 6 to 2 |
| Jonas Winterfeld | 28 | Pratana | First visit booked, nothing recorded yet |
| Ida Solheimer 53, Ruben Castellane 57, Tilda Vosswell 40, Henrik Aldervane 68, Dario Fenmoor 35, Kofi Marrowby 43, Petra Osterwyn 50, Saskia Wendelmoor 47, Emeka Thornavale 41, Ingrid Falkenrath 66, Luca Perrinvale 32, Noor Halvessen 38, Hugo Blackwenner 59, Renata Quillfeather 54, Piotr Zelmarek 45, Maeve Tarrowin 27, Stellan Ostrevik 71, Carmen Vellaroja 43, Casper Windelaar 34 | | Pratana | Regulars with short records |
| Clara Montrose 45, Marek Dvorin 49 | | Both | Regulars; Clara replied *a little worse* after her last visit |
| Yuki Tanabesh 33, Oskar Nybergh 64, Anouk Verhallen 29, Bruno Tavermann 55, Greta Hollenweg 71, Mateo Arrendal 37, Tobias Renholt 52, Bettina Krahenfeld 62, Rafael Dornavant 48, Ayumi Sorrelwood 35, Leif Grantholm 67, Zora Pellingrove 40, Viktor Almsreiter 56, Priya Lanterngate 31, Anselm Rookhaven 74, Delphine Marchevaux 46, Idris Colvenmoor 39 | | Wassana | Regulars with short records |

Fixtures are generated relative to the moment the demo first loads (`src/data/demo/story.ts` holds the stories, `regulars.ts` the people around them, `plan.ts` decides on which days those come, and `fixtures.ts` turns it all into records), on the therapists' working days and inside opening hours in the practice time zone, never overlapping. Noa has a 90-minute session with Pratana from the half hour after next, or first thing on the next working day; three more visits follow that day. From 16:00, when her 90 minutes no longer fit, one last visit may still come before hers. Each therapist has four or five visits today and three to five on every other working day; from about ten o'clock one is already finished, and until 17:00 one is still ahead. Mira sees Wassana tomorrow at 10:00 (the next day Wassana works). Regulars come every one, two or three weeks. Nobody comes twice in a week except Lena, whose flare-up brings her back sooner, and Mira and Noa when the walkthrough's dates fall that way. Every working day ahead keeps at least two free times to book.

When you come back on a later day, the upcoming bookings that passed on an earlier day with nothing done for them come round again: the walkthrough's bookings (Noa, Mira and Sage) take their slot in the current day's story, and the ones that fill the week return at the same weekday and time two weeks on, each at the next opening if the slot is taken. Past visits and everything you entered or changed stay as they are. A demo saved before the story last changed gets the new one and keeps the activity log, and the saved photos and consent choices of clients who are still in it. Open tabs take in each other's saves. *Me → Reset demo data* restores this state.

## A five-minute walkthrough

1. **Entrance.** Choose *I'm a therapist*, type `Pratana Halstrick` and `35`, Continue, *That's me*, *Fill demo sign-in*, Sign in.
2. **Today.** Noa's 90-minute visit is next, with her at-home update from yesterday and a small body preview. *Begin arrival* hands the screen to the client; *Open Session Mode* shows the table display. Turn the figure to match the head of your table (remembered on this device), flip face up/face down, start the session. The synthetic test clock (+1/+10 min) lets you cross zero into *Extra care* without waiting. *Finish* shows booked, actual and extra minutes; confirm the Bonus Care minutes. A timer started by mistake or for training can be put back with *Reset*, which asks first and writes who reset it, for which visit and when to *Settings → Activity log*. A timer nobody stopped (more than four hours past its booking) is never treated as session time: Session Mode shows "Timer left running", and *Finish* asks when the session really ended before any extra care can be confirmed; a timer stopped a little late can be corrected the same way. Corrections are logged too, and the client sees a visit's length only after this review. Until it is corrected, a timer left running is the first notice on its therapist's *Today*, is named on the *Calendar* instead of "In session", and leads *Settings → Activity log* for every therapist.
3. **Client.** Sign out, choose *I'm a client*, `Mira Ellison`, `34`. Tap *Log how I feel* (centre of the bottom bar), tap the left shoulder on the body or choose it from the list, score it, add a sentence, Save: it tells you Wassana will see it before tomorrow's visit. Visits books a therapist; Progress opens with the answer, "Left shoulder, about the same at 5": her figure and her pain curve play the journey together once, a finger on the curve moves both, and *See every entry* holds the tables. The prototype Recovery Index is not shown to clients; Pratana finds it, with its method, under *Clients → Mira Ellison → Progress*; Me holds consent, photos and reports.
4. **Wassana.** Sign in as `Wassana Schlaepfer`, `55`. *Clients → Mira Ellison* shows the dated update ahead of tomorrow's visit. On that day it leads Wassana's *Today*. *Begin arrival* → "Still accurate" on the shoulder, add *Right calf* 3/10 → Session Mode shows both, the calf marked "on the back" until you flip. On a phone there is room for one label beside the body, so several points are listed under it instead and each point on the body carries its score.
5. **Report.** Mira's profile → Notes (private vs for a doctor) → *Prepare report for a doctor* → *Ask Mira to review* → *Mira is here* → she agrees → *Download PDF*.

## Core principles

- The role entrance is presentation; protected backend profile data authorizes therapist/client routes.
- Clients can access only their own records. Therapist-private observations are separate from client-visible information.
- The progress pattern engine is pure, deterministic, versioned, explainable, and unit-tested. Generative narration can never determine a pattern.
- Database grants, Row Level Security, private-storage policies, explicit consent, and fresh authentication protect connected data.
- Demo mode works without Supabase and persists synthetic state locally without claiming synchronization.
- Every workflow is designed for keyboard, touch, reduced motion, responsive layouts, and non-color status cues.
- External providers are optional and sit behind protected adapters with deterministic or manual fallbacks.

Repository-wide rules are in [AGENTS.md](./AGENTS.md).

## Stack

- React 19, Vite 8, and strict TypeScript
- React Router with GitHub-Pages-safe HashRouter
- TanStack Query for server state
- React Hook Form and Zod for structured forms
- Supabase Auth, Postgres, Row Level Security, Storage, Edge Functions, CLI migrations, and synthetic seed data
- IndexedDB through `idb` for allowed demo/offline state
- Vite PWA plugin for the installable application shell
- three.js for the lit anatomical body (Blender-refined, openly licensed model; see `public/models/CREDITS.md`)
- Bespoke accessible SVG progress charts, each one keyboard stop with a spoken summary, and every number in tables
- Radix primitives and a small custom CSS-variable design system
- date-fns, React PDF, and QR rendering
- Vitest, React Testing Library, Playwright, and axe
- Oxlint and Prettier

Versions are reproducible through `package-lock.json`. Node requirements are declared in `.nvmrc` and `package.json`.

## Quick start: synthetic demo

Prerequisites: Node 22 and npm 10 or later.

```sh
git clone <repository-url>
cd AURA
nvm use
npm ci
cp .env.example .env.local
npm run dev
```

The example environment already selects explicit demo mode. Open the local URL printed by Vite, choose either role, and use only the labelled fictional records. No Supabase project or provider key is required.

To reset local demo state, use the in-application reset action. `npm run seed:demo` is for local Supabase auth/relational bootstrap, not browser-only demo fixtures.

### Demo portraits and the body model

Therapist portraits live in `public/portraits/` as a transparent `*-hero.webp` (reveal) and a head-and-shoulders `*-avatar.webp` (lists, bookings, signed-in rail), referenced from `portrait` in `src/data/demo/people.ts`; people without one get a monogram. Connected client portraits are never looked up before authentication.

The female and male figures are built from CC0 Blender Studio base meshes by `scripts/body/` in Blender (see its README and `public/models/CREDITS.md`). It produces `public/models/body-<figure>.glb`, the pictures and their frames in `public/body/<figure>/`, and the surface anchors in `src/features/body/anchors-<figure>.json`. Which figure a client sees comes from the `figure` field of their record.

## Environment variables

Every `VITE_` value is public at build time. Never put a service-role key, AI/transcription key, handoff pepper, provider credential, password, or deploy token in a Vite variable.

| Variable                            | Purpose                                                                 | Safe test default |
| ----------------------------------- | ----------------------------------------------------------------------- | ----------------- |
| `VITE_APP_ENV`                      | `development`, `test`, or explicitly approved `production` presentation | `development`     |
| `VITE_DEMO_MODE`                    | use synthetic local repositories                                        | `true`            |
| `VITE_BASE_PATH`                    | Vite/PWA deployment base                                                | `/` locally       |
| `VITE_SUPABASE_URL`                 | public connected project URL                                            | empty             |
| `VITE_SUPABASE_PUBLISHABLE_KEY`     | public key constrained by RLS/grants                                    | empty             |
| `VITE_ENABLE_PASSKEYS`              | expose configured passkey flow                                          | `false`           |
| `VITE_ENABLE_AI_NARRATION`          | call protected narration adapter                                        | `false`           |
| `VITE_ENABLE_TRANSCRIPTION`         | call protected transcription adapter                                    | `false`           |
| `VITE_ENABLE_SECURE_HANDOFF_LINKS`  | expose deployed token workflow                                          | `false`           |
| `VITE_ENABLE_BROWSER_NOTIFICATIONS` | expose configured browser notifications                                 | `false`           |

The typed parser distinguishes demo and connected modes, reports safe setup errors, never logs values, and falls back to a usable synthetic interface when credentials are absent.

Protected Supabase Edge Function configuration may include `AI_PROVIDER`, `AI_PROVIDER_URL`, `AI_API_KEY`, `TRANSCRIPTION_PROVIDER`, `TRANSCRIPTION_API_KEY`, `HANDOFF_TOKEN_PEPPER`, `RATE_LIMIT_PEPPER`, `APP_ORIGIN`, `APP_BASE_URL`, and future messaging credentials. Supabase injects its URL, anon key, and service-role key into functions; none may enter Vite. Set project-managed server values only in ignored `supabase/functions/.env.local` or with `supabase secrets`; see [Supabase setup](./docs/SUPABASE_SETUP.md).

## Common commands

```sh
npm run dev          # Vite development server
npm run build        # strict TypeScript + production Vite build
npm run preview      # serve dist locally
npm run lint         # Oxlint
npm run format       # write Prettier formatting
npm run format:check # verify formatting without writes
npm run typecheck    # strict TypeScript without emit
npm test             # one-shot unit/component suite
npm run test:watch   # Vitest watch mode
npm run test:coverage # Vitest coverage report
npm run test:e2e     # Playwright critical flows
npm run test:a11y    # Playwright + axe flows
npm run seed:demo    # local, protected Supabase demo bootstrap
```

Before describing work as complete, run and observe at minimum:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

See [Testing](./docs/TESTING.md) for browser installation, SQL/storage authorization tests, accessibility review, PWA checks, and the exact delivery-evidence format.

## Production build

Build a credential-free repository Pages artifact locally:

```sh
VITE_APP_ENV=test \
VITE_DEMO_MODE=true \
VITE_BASE_PATH=/AURA/ \
npm run build
```

Preview it at the same base:

```sh
npm run preview
```

Vite writes the static application to `dist/`. HashRouter keeps protected client routes after `#`, so Pages does not need rewrite rules.

## Supabase local setup

Docker is required for the local stack.

```sh
npx supabase start
npx supabase db reset
npx supabase test db
```

`db reset` applies ordered files under `supabase/migrations` and then `supabase/seed.sql`. Use only synthetic seed records. Obtain the local URL and publishable/anon key with `npx supabase status`, place only those public values in ignored `.env.local`, and set `VITE_DEMO_MODE=false`.

Auth users cannot be safely represented as usable passwords in SQL seed files. Copy `supabase/scripts/.env.example` to ignored `supabase/scripts/.env.local`, supply only the local stack values and your own 14-or-more-character synthetic passwords, then run `npm run seed:demo`. The bootstrap hard-refuses non-local targets, never prints credentials, and updates only the fixed synthetic users linked by the relational seed. Never commit its credential file or enable public therapist signup.

Apply a hosted schema only after reviewing pending migrations, grants, policies, constraints, and delete behavior:

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase migration list
npx supabase db push
```

Deploy only implemented Edge Functions, for example:

```sh
npx supabase secrets set --env-file <path-to-uncommitted-function-env>
npx supabase functions deploy narrate-insight
npx supabase functions deploy resolve-username
npx supabase functions deploy secure-handoff
npx supabase functions deploy admin-users
```

Provider-free deterministic/manual fallbacks remain usable when functions or provider keys are absent. Full local/hosted instructions, protected secret handling, demo-user bootstrap, and verification live in [Supabase setup](./docs/SUPABASE_SETUP.md).

## Supabase authentication redirects

HashRouter callbacks end in `#/auth/callback`. Allow local origins and the deployed site in **Supabase Dashboard → Authentication → URL Configuration**:

The browser auth client uses PKCE so Supabase can return the short-lived code without competing with the HashRouter fragment. Keep PKCE and URL session detection enabled when changing auth configuration.

```text
http://localhost:5173/**
http://127.0.0.1:5173/**
https://<owner>.github.io/AURA/**
https://<owner>.github.io/AURA/#/auth/callback
```

For a future custom domain, add `https://<custom-domain>/**` and `https://<custom-domain>/#/auth/callback`, update the Site URL, and remove obsolete entries only after testing the transition.

## GitHub Pages

CI runs clean install, lint, type checking, unit/component tests, production build, and Playwright Chromium smoke tests. A successful CI run on `main` triggers the official Pages artifact/deployment workflow.

The actual repository name is uppercase `AURA`, so the default is case-sensitive:

```text
URL:  https://evoryder8-collab.github.io/AURA/
Base: VITE_BASE_PATH=/AURA/
```

The brief's `/Aura/` form is an example and is not the correct path for this repository.

This repository's Pages source is configured as **GitHub Actions**. Do not change it to a branch folder.

For a custom domain, configure/verify it in repository Pages settings, set `VITE_BASE_PATH=/`, update Supabase redirects and the Edge Function `APP_ORIGIN` plus `APP_BASE_URL`, redeploy, and test auth/assets/PWA scope. A `CNAME` file alone does not configure the domain.

See [GitHub Pages](./docs/GITHUB_PAGES.md) for public build variables, first deploy, custom domains, troubleshooting, and rollback.

## Repository architecture

```text
src/
  app/          providers, router, layouts
  components/   custom design system, feedback, navigation
  features/     role and treatment workflow verticals
  domain/       deterministic engine, rules, types, validation
  data/         repository contracts plus demo/Supabase adapters
  lib/          dates, offline, security, formatting
  styles/       semantic tokens and responsive foundations
supabase/
  migrations/   schema, grants, RLS, storage, functions
  functions/    protected server adapters
  tests/        SQL authorization/storage tests
  seed.sql       relational synthetic fixtures
docs/           engineering and operations references
```

The connected auth boundary and core client/appointment data access use explicit adapters; domain code does not import React or Supabase, and view components do not scatter raw Supabase queries. Connected therapist Today/Clients views and client appointment selection now consume those protected adapters, while the published synthetic experience continues to use the IndexedDB-backed demo store. Connected navigation deliberately hides clinical screens that have not yet been promoted. Before enabling a non-synthetic deployment, each remaining clinical workflow must receive a connected adapter and independent security review rather than silently writing local state. See [Architecture](./docs/ARCHITECTURE.md) and [Data model](./docs/DATA_MODEL.md).

## Feature flags and fallback behavior

Flags are false by default and must not reveal non-functional controls.

| Capability            | When disabled/unavailable                                                        |
| --------------------- | -------------------------------------------------------------------------------- |
| Passkeys              | email/password remains available; therapist TOTP follows configured Auth support |
| AI narration          | deterministic therapist/client templates preserve the complete insight workflow  |
| Transcription         | manual structured/text note entry remains fully usable                           |
| Secure handoff links  | authenticated therapist PDF preview/download remains available                   |
| Browser notifications | in-application due state/outbox remains available                                |

The application does not require external SMS, email, AI, transcription, or passkey providers to exercise the synthetic treatment workflow.

## Security summary

- RLS and deliberate grants apply to every exposed application table.
- Connected roles come from protected `profiles`, not entrance state or user-editable metadata.
- Therapist-private notes and draft insights are absent from client-safe data surfaces.
- Private objects use non-guessable paths and authenticated/short-lived access; health details and names are excluded from filenames.
- Photography and handoff workflows check active consent; sensitive views/actions require fresh authentication.
- Handoff tokens are opaque, expiring, revocable, and stored only as hashes.
- Audit records contain allowlisted IDs/metadata and are append-only for application users.
- Service workers never cache tokens, private photos, PDFs, voice notes, or unrestricted authenticated API responses.

Read [Security](./docs/SECURITY.md) before changing auth, RLS, storage, consent, narration, offline, or handoff behavior.

## Documentation

- [Design system](./docs/DESIGN_SYSTEM.md)
- [Architecture](./docs/ARCHITECTURE.md)
- [Data model](./docs/DATA_MODEL.md)
- [Security and privacy](./docs/SECURITY.md)
- [Implementation plan](./docs/IMPLEMENTATION_PLAN.md)
- [Supabase setup](./docs/SUPABASE_SETUP.md)
- [GitHub Pages](./docs/GITHUB_PAGES.md)
- [Testing](./docs/TESTING.md)

## Known limitations

- The redesigned clinical workflows (check-in observations, arrival confirmations, Session Mode, Bonus Care, therapist notes, doctor reports, photos) run on the synthetic local store. Connected (Supabase) mode still shows only Today, Clients, Visits and Settings; promoting the rest needs repository adapters, migrations, grants and RLS (mapping in [Data model](./docs/DATA_MODEL.md)).
- Demo data lives in each browser's IndexedDB: what you enter on a phone is not visible on another device. *Reset demo data* restores the story.
- The Session Mode test clock is a synthetic-demo control for crossing the end of a booking quickly; it does not exist in connected mode.
- The activity log of session timer resets lives in the same browser storage as the rest of the demo: the app never edits or removes an entry (it also survives *Reset demo data*), but clearing the browser's site data removes it, and every therapist can read it because the product has no practice-owner role yet. A tamper-proof, owner-only log needs the connected backend: its append-only `audit_events` table would take a `session.timer_reset` action in `record_audit_event`, plus an owner role and policy.
- A timer left running raises a notice inside the app only, on the device where the session was started: nothing is sent to the therapist's phone or to the practice owner. A real message needs the connected backend, where a scheduled check would write to the provider-neutral `notification_outbox` and a push, email or SMS adapter would deliver it; the product also has no owner role to address it to yet.
- *Print* opens the browser print dialog for the PDF; on some Safari versions it may print a blank page. *Download PDF* is the reliable path.
- The figure needs WebGL; without it the same model's print renders are shown with identical marker positions.
- Prototype pattern thresholds are labelled **not clinically validated** and require professional judgment.
- This test build is not a jurisdiction-specific consent, guardian, retention, deletion, medical-record, or regulatory solution.
- AI/transcription/messaging/passkey/secure-link behavior depends on protected provider or Edge Function configuration; deterministic/manual/in-app fallbacks cover the core workflow.
- Browser Wake Lock, camera, notifications and PDF download behavior vary by browser/device and are feature-detected.
- GitHub Pages hosts only public static assets. It cannot protect server secrets or replace Supabase authorization.

## Production-readiness warning

Do not remove the synthetic indicator, set `VITE_APP_ENV=production`, or introduce real client data merely because the application builds. Production requires, at minimum, independent security/privacy review, local and hosted RLS/storage test evidence, MFA/fresh-auth verification, provider and data-processing review, backup/restore, retention/deletion and incident-response procedures, monitoring, accessibility review, content/clinical-language review, deployment hardening, and explicit owner approval.

The next engineering priority is always the highest unchecked acceptance gate in [the implementation plan](./docs/IMPLEMENTATION_PLAN.md), with authorization and data-isolation blockers taking precedence over feature expansion.
