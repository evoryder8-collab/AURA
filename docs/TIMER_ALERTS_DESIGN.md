# Timer alerts: design

Status: proposed on 9 December 2026. Not approved. Nothing in this document is built.

## What the practice owner asked for

A therapist can leave the room with the session timer still running. The practice owner asked that the therapist's phone be told when that happens, and that the practice owner be told too.

Today the app shows a "Timer left running" notice on Today, on the calendar, and in the activity log. The notice appears only inside the app, and only on the device where the session was started.

## Why a phone cannot be told today

Four things are missing. Each one was confirmed in the repository or in the Supabase account on 9 December 2026.

- **No server knows that a session started.** Session Mode and the finish screen read and write the browser-local demo store. No code in `src/` writes `session_records`. `README.md` lists Session Mode among the workflows that connected mode does not have.
- **No backend is running.** The Supabase account has no project for AURA. The migrations, the seed, and the four Edge Functions exist only in `supabase/`.
- **Nobody is the practice owner.** `user_role` has two values, `therapist` and `client`. `202607140006_therapist_teams_and_assignments.sql` says it "deliberately does not invent a practice-owner or administrator role".
- **Nothing sends anything.** `notification_outbox` exists, but no job fills it and no worker reads it. There is no scheduler (`pg_cron`, `pg_net`), no table of phone subscriptions, and no push code in `src/` or in the service worker.

A real alert is therefore the last step of a larger project. The largest part is moving the session timer onto a server.

## Goals

1. A therapist's phone shows an alert when her session timer is still running 30 minutes after the planned end. The alert arrives with AURA closed and the phone locked.
2. If the timer is still running 2 hours after the planned end, the therapist gets a second alert and the practice owner gets one.
3. A tap on the alert opens the screen where the timer can be finished.
4. A session that one device starts is visible as running on every device the therapist signs in on.
5. The existing in-app notice keeps working, now from server data.

The planned end is `started_at` plus `booked_minutes`.

## Not in this project

- Alerts to clients: appointment reminders and next-day follow-up messages. The delivery path is built so that those messages can use it later.
- SMS or email delivery.
- Moving arrival, pain points, notes, Bonus Care, reports, or photos to the server. After this project a practice still cannot run its whole day in connected mode.
- A practice owner who can open client records, or who can stop a timer for a client she does not treat herself.
- A screen for changing the 30-minute and 2-hour thresholds.
- Quiet hours. A phone's own Do Not Disturb setting covers the night.
- A native iPhone or Android app.

## What would make this a failure even if it works

- An alert, a log line, or an outbox row that carries a client's name or any health detail.
- A therapist who can delete, cancel, or change the alert addressed to the practice owner.
- A practice owner flag that opens client records.
- An alert that says the session is over when the therapist is still treating. The text must ask, not assert.
- A Settings switch that reads "on" while the phone can no longer receive anything.
- Real staff or client data on the backend before the practice owner approves it. `AGENTS.md` requires synthetic data until then.

## Constraints

- **iPhone.** Safari delivers web push only to a web app that was added to the Home Screen, on iOS 16.4 or later. The permission prompt must follow a tap. After "Don't Allow", iOS does not ask again for that web app.
- **Supabase plan.** The organization is on the Free plan, which allows two active projects. Two are active. Free projects pause after a quiet week, and a paused project sends no alerts.
- **This machine.** Docker, the Supabase CLI, and Deno are not installed. The pgTAP tests in `supabase/tests` run in CI (`.github/workflows/ci.yml`).
- **Public demo.** `https://evoryder8-collab.github.io/AURA/` is the synthetic demo and must stay as it is.
- **Shared address.** Every GitHub Pages site of this account is served from `evoryder8-collab.github.io`. The connected app keeps its sign-in session in that address's browser storage (`src/data/supabase/client.ts`), where every other page on the same address can read it. The connected test site therefore needs an address of its own.
- **Test sign-ins.** The accounts in `supabase/seed.sql` get an unrecoverable random password, and `supabase/scripts/bootstrap-demo-users.ts` refuses every host except localhost. A hosted backend has no account that anyone can sign in to until one is created on purpose.
- **Privacy rules.** `AGENTS.md` and `docs/SECURITY.md` keep client names and health details out of logs and payloads, keep provider credentials out of `VITE_` values, and forbid caching tokens in the service worker.
- **Authorization.** The role-selection screen never decides who the practice owner is. Backend data does.

## Approaches considered

**A. The server watches the timer and sends web push to the installed app. Chosen.** The session lives in `session_records`. A scheduled job finds timers past a threshold. A worker sends a push message to each phone the staff member registered. This approach costs no money per message and reaches a locked phone. It needs the Home Screen install on iPhone and one "Allow" tap.

**B. The phone sets its own alarm when the timer starts. Rejected.** A browser cannot show a notification at a later time once the app is closed or the phone is locked. The practice owner's phone could never be reached, because it does not know the session exists.

**C. The server watches the timer and sends SMS or email. Not now.** SMS reaches any phone with no install. It costs money per message and needs a provider account and staff phone numbers on the server. Email is slow to notice. `notification_outbox.channel` already allows `email` and `sms`, so either can be added later without a redesign.

**D. A native app. Rejected.** A native app is a separate product with its own store review and release cycle.

Approach A is the only one that meets goals 1 and 2 at no running cost per message.

## The design

### How an alert travels

1. The therapist starts the timer. The app inserts a row in `session_records` with `finished_at` empty.
2. Every 5 minutes a `pg_cron` job runs one SQL function. The function finds every row with no `finished_at` whose planned end is more than 30 minutes or more than 2 hours in the past.
3. For each such row the function records one alert per recipient and threshold. A unique key on session, recipient, and threshold makes a repeated run harmless.
4. The same job calls an Edge Function through `pg_net`. The Edge Function takes the pending alerts, writes the text, and sends one web push message to each phone that the recipient registered.
5. The phone shows the alert. A tap opens AURA on the right screen.
6. When the therapist finishes or resets the timer, the pending alerts for that session are cancelled.

An alert is at most 5 minutes late.

### When an alert is sent

| Time after the planned end | Therapist who started the timer                                                                                | Practice owner |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------- |
| 30 minutes                 | first alert                                                                                                    | nothing        |
| 2 hours                    | second alert                                                                                                   | one alert      |
| 4 hours                    | nothing new. The in-app notice now reads "Timer left running", as it does today (`MAX_OVERRUN_MINUTES = 240`). | nothing new    |

Alerts stop when the timer stops. The in-app notice stays until the end time is corrected.

If the practice owner started the timer herself, she gets the therapist alerts only. If no practice owner is set, only the therapist is alerted. If the therapist registered no phone, her alert is recorded as undeliverable and the practice owner's alert still goes out at 2 hours.

### What an alert says

No alert names a client or mentions anything about treatment. Times are shown in the practice time zone.

| Alert                   | Title                            | Text                                                                                        |
| ----------------------- | -------------------------------- | ------------------------------------------------------------------------------------------- |
| Therapist, 30 minutes   | Session timer still running      | Your 09:00 visit was planned to end at 10:30. Finish it if the session is over.             |
| Therapist, 2 hours      | Session timer still running      | Your 09:00 visit has been running for 3 hours 30 minutes. Finish it if the session is over. |
| Practice owner, 2 hours | A session timer was left running | Pratana Halstrick's 09:00 visit has been running for 3 hours 30 minutes.                    |

On the lock screen the therapist's first alert looks like this:

```text
AURA                                   now
Session timer still running
Your 09:00 visit was planned to end at
10:30. Finish it if the session is over.
```

A tap on a therapist alert opens Session Mode for that visit. A tap on the practice owner's alert opens the activity log.

### The practice owner

The practice owner is a staff account with one flag set in backend data. The flag does two things. It addresses the 2-hour alert to that account, and it lets that account read the session timer lines of the activity log for her practice.

The flag grants nothing else. Row Level Security on client records, sessions, and notes does not change.

The flag is set with SQL by whoever runs the backend. No screen changes it. A practice can have more than one practice owner.

### The activity log in connected mode

Today the activity log exists only in the demo (`SettingsPages.tsx` shows it when `env.demoMode` is true). The reset dialog in Session Mode already promises that a reset "is recorded in the practice activity log", so connected mode needs the log for that sentence to be true.

The connected activity log shows three kinds of lines:

- a timer that is still running 2 hours after its planned end, at the top and marked "Not stopped yet",
- a timer reset, and
- an end-time correction.

Each line holds the staff member's name, the visit time, the time of the action, and the minutes on the timer. No line holds a client name.

The practice owner reads every line in her practice. A therapist reads the lines that name her. The current policy `audit_events_select_non_assignment_therapist` lets every therapist in a practice read every audit row, so the timer lines need a narrower policy.

### The session timer on the server

Connected mode gains Session Mode with four actions: start, finish, correct the end time, and reset.

- The actions go through a new repository contract next to the ones in `src/data/repositories/contracts.ts`. The demo implementation keeps the local store. The Supabase implementation writes `session_records`.
- The existing policies decide who can write, and this design keeps them. The assigned therapist inserts a row for herself. Any therapist assigned to that client can then finish, correct, or reset it, so a colleague who finds the tablet running can stop the timer. A trigger keeps `started_at` and the identity columns fixed after the insert.
- A reset and an end-time correction each write an audit line, `session.timer_reset` and `session.finish_corrected`, that names who did it. A reset deletes the session row, so the audit line is the only trace that the timer ran.
- Database triggers write both lines through `aura_private.append_audit_event`, the way `session.completed` is written today. The browser cannot write or forge them. `docs/DATA_MODEL.md` planned both lines through `record_audit_event`, but that function allows neither action and refuses metadata, so this design deviates.
- `actual_minutes` allows at most 720. A stop that comes more than 240 minutes after the planned end is stored with `finished_at` set and `actual_minutes` empty until the therapist corrects the end time. No minutes from such a stop reach the client.
- The left-running rule stays in `src/domain/care/session.ts`. Connected screens call the same function with server data.
- Session Mode in connected mode shows the visit, the timer, and its controls. The body with pain points needs the arrival workflow, which stays local. In its place the screen says that pain points are not available in the connected test build.

### Notifications on this phone

Settings gains one section for staff, shown only in connected mode with `VITE_ENABLE_BROWSER_NOTIFICATIONS` on.

```text
Notifications on this phone
Off

AURA tells this phone when your session timer is still
running 30 minutes after the planned end, and again after
2 hours. After 2 hours the practice owner is told too.

[ Turn on notifications ]
```

The section always shows the real state, read from the browser and the server each time Settings opens:

| State                              | What the section shows                                          |
| ---------------------------------- | --------------------------------------------------------------- |
| iPhone, opened in Safari           | Steps to add AURA to the Home Screen. No button.                |
| Not yet asked                      | **Turn on notifications**                                       |
| On                                 | "On for this phone", **Send a test notification**, **Turn off** |
| Blocked in the phone's settings    | Where to allow notifications for AURA again                     |
| The phone dropped its registration | "Off", with **Turn on notifications** again                     |

**Turn on notifications** asks the browser for permission, registers the phone, and stores the registration in a new table. A staff member can read and delete only her own registrations. **Turn off** deletes the registration on the server and in the browser.

Signing out deletes the registration of the device in hand, and only that one. Connected sign-out ends the session on every device (`scope: 'global'` in `AuthProvider.tsx`). If it also cleared every registration, signing out on the room tablet would silence the therapist's own phone, which is the case this project exists for.

The service worker gains two handlers: one shows the alert, and one opens the app on a tap. The service worker still caches no tokens and no API responses.

### Rules that keep an alert honest

Each rule gets a test that tries to break it.

- A client can read no alert and no phone registration.
- A therapist can read her own alerts. She cannot read, change, cancel, or delete the record of an alert addressed to someone else. Stopping the timer is the one way to end an alert early, and stopping leaves an audit line.
- A staff member in another practice sees nothing.
- Only the server creates alerts and marks them sent. The browser cannot.
- The current `notification_outbox` policy lets any therapist assigned to the client do everything to a row. Staff alerts must not fall under that policy.
- The sending key (the VAPID private key) exists only as an Edge Function secret. The matching public key is a `VITE_` value, which is public by design.
- The scheduled call to the Edge Function carries a secret from Supabase Vault. A request without the secret is refused.
- Logs carry row ids and counts. They carry no endpoint, no key, no name, and no alert text.

## Stages

Each stage ends in a check that the practice owner can see or that CI proves. No stage starts before the one above it passes.

| Stage                          | What gets built                                                                                                                                                                                                                     | Done when                                                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Test backend                | A Supabase project in Zurich with the existing migrations, seed, and Edge Functions. A connected test site at its own address. Two test sign-ins, a therapist and a practice owner, on email addresses the practice owner controls. | The test therapist signs in on the connected test site on a phone.                                                                        |
| 2. Timer on the server         | Connected Session Mode with start, finish, correct, and reset, plus the two audit actions.                                                                                                                                          | A timer started on one device shows as running on a second device.                                                                        |
| 3. Notifications on this phone | The registration table, the Settings section, the service worker handlers, and the sending Edge Function.                                                                                                                           | **Send a test notification** makes a real iPhone and a real Android phone show an alert with AURA closed.                                 |
| 4. The watch                   | The scheduled job, the alert records, and the therapist's two alerts.                                                                                                                                                               | A synthetic session whose start is moved 31 minutes past its planned end produces one alert on the therapist's phone, and only one.       |
| 5. Practice owner              | The flag, the 2-hour alert, and the activity log in connected mode.                                                                                                                                                                 | The same session moved past 2 hours alerts a second account marked as practice owner. The alert and the activity log show no client name. |

Stage 3 comes before stage 4 on purpose. Delivery to an iPhone is the part most likely to surprise, so it is proven with a test button before anything depends on it.

## How each stage is checked

- **Database rules:** pgTAP tests in `supabase/tests`, run by CI against a local Supabase. They cover the thresholds, repeated runs, cancellation on finish, and every rule in "Rules that keep an alert honest".
- **Sending:** Deno tests with a fake push endpoint. They cover success, a dead registration (the push service answers 404 or 410 and the registration is removed), and bounded retries. No CI job runs Deno tests today: `ci.yml` has the jobs `validate` and `database`, and the existing `supabase/functions/tests/security_test.ts` runs nowhere. Stage 3 adds a job that runs both.
- **Screens:** Vitest for each Settings state and for connected Session Mode. Playwright with a stubbed push API for the turn-on flow.
- **Real phones:** the practice owner's own iPhone and one Android phone, against the test backend. Nobody but a person holding the phone can confirm that it buzzed. The server side of the same check is a row marked sent and a success answer from the push service.
- `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` pass before each stage is called done.

## Known limits

- An iPhone receives nothing until AURA is on the Home Screen and notifications are allowed. A therapist who skips that step gets only the in-app notice. The practice owner's alert still works if the practice owner's phone is set up.
- iOS can drop a registration without telling the app. The Settings section shows the real state when it opens, and the test button lets a therapist check.
- Do Not Disturb and Focus modes silence the alert.
- A session started with no connection is unknown to the server until the phone syncs. The watch starts from that moment.
- On the Free plan the backend pauses after a quiet week and alerts stop silently.
- A phone that was signed out from another device keeps its registration until AURA is next opened on it. Until then it still receives that staff member's alerts, which carry no client data.
- The iPhone install and the notification permission belong to the site's address. If the connected site moves to another address, every phone repeats the setup.

## Decisions made in this design

These are the designer's calls. The practice owner has not confirmed them.

1. Web push, not SMS or email.
2. First alert at 30 minutes after the planned end. Second alert and practice owner alert at 2 hours.
3. The practice owner is a flag on a staff account, set in backend data. It is not a new kind of account.
4. The practice owner sees the therapist's name and the visit time. The practice owner does not see the client's name and cannot stop or correct the timer.
5. No alert names a client. The practice owner's alert names the therapist.
6. Connected Session Mode ships with the timer and without the body and pain points.
7. The thresholds are fixed. No screen changes them.
8. The test backend holds fictional clients only.
9. Any therapist assigned to the client can stop, correct, or reset the timer, as the database allows today. Each action records who did it.
10. The practice owner reads every session timer line in the activity log. A therapist reads the lines that name her.
11. Signing out removes the alerts from that device only.

## Decisions the practice owner must make

1. **Where the backend lives, and what it costs.** The Free plan has no free slot. The recommended route is a new Supabase organization for AURA on the Pro plan, about $25 a month for one project by Supabase's own pricing example. It never pauses, and it keeps the practice's data apart from the owner's other apps. The free route is to pause one of the two active projects. The practice owner creates the organization and enters payment details. The builder does not.
2. **Where the connected test site lives.** It needs an address of its own. The recommended route for the test is a free static host that gives each site its own address, such as Vercel or Cloudflare Pages. Before real staff use it, the site moves to a domain the practice controls.
3. **Which two email addresses become the test sign-ins.** One is the test therapist and one is the test practice owner. The practice owner sets both passwords. The builder never sees them.
4. **When real staff may use it.** Until the practice owner says so, only test accounts and fictional clients exist on the backend.

## Left to the builder

- Table and function names, and whether staff alerts extend `notification_outbox` or get their own table, as long as the rules above hold.
- How the service worker gains its handlers (`importScripts` with the current `generateSW` build, or a switch to `injectManifest`).
- The push message format. Apple's Declarative Web Push format is worth using because an iPhone can show it even when the service worker fails to run.
- How the thresholds are kept the same in SQL and in `src/domain/care/session.ts`.
- How a session started offline reaches the server through the existing queue in `src/lib/offline`.
- The exact wording of the Settings section and the practice owner's notice.
- How the connected test site is built and published.
- The one-time step that creates the first staff account on a hosted backend. `admin-users` can invite staff only when a therapist already exists. No password may pass through the builder or the repository.
