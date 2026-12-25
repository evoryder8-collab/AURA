# AURA design system

Third pass, December 2026: calm behind, bright in front. The second pass glowed everywhere, so graphs and progress were hard to follow. This is the contract every screen follows.

## The idea

A private retreat under a night sky. The sky is quiet, surfaces are deep, and the only bright things are the data and the one action that matters.

- **One glance, one answer.** A screen or section opens with the answer in words or one big number. The chart shows it, details come after.
- **Better always moves the same way.** On tracks and bars, right is better. On the pain curve, down is better and the colour cools. Say the direction in words too.
- **Colour has three jobs.** The heat ramp means pain and nothing else. Lagoon (aqua, sky, violet) means every other measure. Sunset means the main action and gifted care. Text uses the text inks.
- **One hero surface per screen.** Everything else is a plain card or lies flat. Never put a card in a card; group with space, a heading or `tone="flat"`.
- **Only what was recorded.** Curves pass through the entries and never rise above or fall below them. A gap stays open and is called "No entries".

The sky (`LivingSky`, `src/components/sky/`) is a WebGL field of broad, soft light at low resolution and 30 frames per second. It pauses in a hidden tab, dims in Session Mode, holds one still frame under reduced motion, and falls back to CSS light without WebGL.

## Tokens (`src/styles/aura.css`)

| Job | Tokens |
| --- | --- |
| Text | `--text`, `--text-soft`, `--text-dim` (all at least 4.5:1 on cards). `--text-faint` is decoration and never carries information. |
| Surfaces | `--surface` (cards), `--surface-hero`, `--surface-flat` (grouping), `--well` (sunk: fields, tracks), `--glass-strong` (bars, sheets) |
| Pain | `--pain-0`, `--pain-low`, `--pain-mid`, `--pain-high`, `--pain-max`. In code use `painRamp(value)`, continuous from 0 to 10. |
| Other measures | `--aqua`, `--sky`, `--violet`, `--lagoon` |
| Action, gifts | `--sunset`, `--lantern` (also the focus ring) |
| Concern, errors | `--rose` |
| Shape, space, time | `--r-xs … --r-xl`, `--r-pill`; `--s-1 … --s-12`; `--ease`, `--ease-soft`, `--t-fast`, `--t-med`, `--t-slow` |

Night backgrounds are `--ink-950 … --ink-600`. Lines are `--line` and `--line-strong`, for separating rows and not for outlining boxes.

## Type

System font. Nothing is smaller than 14px, except axis ticks at 13px. Sentence case everywhere: no tracked capitals, no small label above a heading, no facts strung together with middle dots, no em dashes in copy.

`.figure` is the big answer as a number. Headings are `.title-lg` and `.title-md`; running text is `.lead`, body, `.muted` and `.small`. Changing numbers use `.num` (tabular). `.gradient-text--dawn` is for the greeting name only. `.eyebrow` is retired: older screens still print it, new ones do not.

## Primitives

- `components/design-system`: `Card` (tones `default`, `hero`, `flat`, `soft`, `gold`, `concern`), `Button` (primary is sunset, one per screen; `secondary`, `ghost`, `danger`; sizes `sm`, `md`, `lg`; `fullWidth`), `Modal` (a sheet on phones, centred from 760px), `Field`, `Input`, `Select`, `Textarea`, `Badge`, `PageHeader`, `Spinner`.
- `components/ui`: `Portrait` (falls back to initials), `PainChip`, `painRamp`, `painWord`, `ScoreScale` (0 to 10 as buttons, arrow keys; for scores taken with the therapist), `Ranges` (keeps "5–6/10" and "10:00–10:45" on one line), `Segmented` (labels wrap to two lines, then the choice stacks into fewer columns by itself).
- `features/check-in/HeatScale`: the slider a client uses to say how strong it is, at home, when checking in and the day after.
- Layout classes: `.page`, `.stack`, `.row`, `.row--between`, `.row--wrap`, `.grid-2`, `.list`, `.empty`, `.back-link`, `.divider`, `.visually-hidden`. `.icon-button` is the 44px round control.
- Feature styles live in a CSS file beside the feature and use the tokens. Never hard-code a new palette.

## Charts (`@/components/charts`)

Plain props in, no store access and no domain rules: the screen passes values from `src/domain/care` and `src/data/demo/selectors.ts`. Times are milliseconds.

| To answer | Use | Main props |
| --- | --- | --- |
| How has pain gone? One per screen, the hero | `JourneyCurve` | `label`, `entries` (`id, at, value, source?, note?`), `visits` (`id, at, name, portrait?`), `from`, `to`, `now`, `cursor`, `onCursor`, `playing`, `onPlayEnd`, `onTravel`, `ready` |
| What was it then, what is it now, across measures? | `CometTracks` | `label`, `rows` (`id, label, latest, first?, change?, detail?, tone?, polarity?`), `ends` |
| How far does a joint move? Shown by the client's own figure | `MovementArc` | `figure`, `movement`, `side`, `label`, `latest`, `first?`, `typical`, `caption?` |
| How did it feel after each visit? | `ResponseStrip` | `label`, `visits` (`id, at, value` from -2 to 2 or `null`, `word, who, portrait?`), `summary?` |
| How did one 0 to 10 measure change by visit? | `LevelBars` | `label`, `points` (`id, at, value, who?`), `ends`, `max?`, `format?`, `summary?` |
| How near is a goal? Higher is easier | `GoalPath` | `label`, `points` (`id, at, value`), `summary?` |
| The shape of a series, in a row or a card | `Spark` | `label`, `points` (`at, value`), `from?`, `to?`, `ends?` |
| One index from 0 to 100 | `IndexArc` | `label`, `value`, `first?`, `caption?` |
| What does today look like? | `DayRibbon` | `label`, `bookings` (`id, start, minutes, name, state, detail?, pain?`), `now`, `onSelect?` |
| How is a whole practice doing? | `CometField` | `label`, `groups` (lists of `id, name, first, latest`) |

- In `CometTracks`, `place` runs from 0 to 1 and 1 is always better, so turn pain and stiffness around (`1 - value / 10`). Pain rows take `tone: 'pain'`. Take the words in `change` from `changeAmount()`, and `polarity` from the trend, so a difference too small to count has no colour of its own.
- `JourneyCurve` prints its first and latest score by itself, so the heading above says what they mean ("Down from 7 to 2", from `changePhrase()`). With one entry it becomes a small composition without a plot, with none a sentence. `cursor` and `onCursor` keep a body map or a list on the same moment; `onTravel` gives the level under the light on every frame of the entrance, and `ready={false}` holds that entrance until the body map has loaded.
- `Spark` always shows the whole 0 to 10 scale. In `Spark` and `GoalPath`, dots bridge more than 8 days without an entry, and the light under each stretch fades at both ends (`RunFade`). `ends` (two captions, usually dates) makes it a small chart with both scores written at its ends; give it 130px of height or more.
- `DayRibbon` stands tall when there is room and any booking has a `detail` or a `pain`. Where the names do not fit, it is a list that its hours carry.
- `CometField` is one still picture with one spoken `label`: put the same people in a list under it. Where the names do not fit under the comets, each person gets a named row.
- To run it again, put `ReplayButton` (`playing`, `onToggle`, `label?`, and `text` to print its words) beside the heading and pass `playing` and `onPlayEnd`. Never a full-width bar.
- `AnimatedNumber` counts to a value. `useReveal` gives your own drawing the same entrance: it returns `ref`, `phase` (`waiting`, `running`, `done`) and `progress`.
- Every chart has a spoken name and summary. Those with several values are one tab stop: arrow keys, Home and End move the reading, Escape puts it down, and finger or pointer do the same.
- With a `summary`, the line above `ResponseStrip`, `LevelBars` and `GoalPath` says it at rest and the entry being read while there is one.
- Every chart fills the width it is given, from 240px; `ResponseStrip`, `LevelBars` and `GoalPath` go down to 140px beside their own words. Leave the height alone unless the layout needs it.

Gallery, development only: open `/gallery.html` on the dev server, or `/gallery.html?only=journey` for one section. It is not part of the build.

## Motion

- A chart tells its story once, when a quarter of it is on screen, in 0.9 to 1.8 seconds. Then it is still; only the latest point breathes.
- Numbers count while the light travels and land with it.
- Animate transforms, opacity and dash offsets. No blur filters over large areas: glows are gradients or layered faint strokes.
- Frosted glass: write `backdrop-filter` alone. The build adds the `-webkit-` form; with both in the source it drops the standard one, and Chrome then shows no glass. Keep the fill solid enough to read on without the blur.
- Under reduced motion everything is born finished and a replay steps from entry to entry. Without `IntersectionObserver`, as in tests, charts are finished at once too.
- Charts below the fold wait. A full-page screenshot must scroll first or use reduced motion.

## Shells

- Client: bottom bar (Home, Progress, centre **Log how I feel**, Visits, Me); a side rail with the same items from 1000px.
- Therapist: bottom bar on phones (Today, Clients, Calendar, Settings); a side rail with portrait from 1000px. Session Mode and arrival intake are full-screen routes outside the shell.
- "Demo with fictional data" is one quiet line at the top of the page on phones and in the rail on wide screens. It never covers content.

## Rules

- Plain words a client would say ("Log how I feel", "Visits", "Extra care"). No coined feature names.
- Recorded, observed, pattern, consider review, requires professional judgment. Never diagnostic, causal, curative or guaranteed-outcome language. Massage is never said to have caused a change.
- Every figure on a screen comes from one shared calculation (`src/domain/care`, `src/data/demo/selectors.ts`), so two numbers can never disagree.
- Gaps are information, never failure. A missed day is simply a gap.
- 44px touch targets, visible focus (`:focus-visible` lantern ring), screen-reader names on every control, errors announced (`role="alert"`), and never colour alone: a number, a word or a shape says it too. Forced colours keep edges and values.
- Check 320, 375, 390, 430, 768×1024, 1180×820, 1440×900 and 1920×1080. No sideways scroll, no text scaled down to fit, no labels touching.
- No template tells: accent bars beside headings, concentric halo rings, outlines around everything, pastel boxes, or the same fact twice.
- Demo data is fictional and stays in this browser (IndexedDB); never imply it is synced. Connected mode keeps clinical screens hidden until they have protected adapters.
