# Development plan (F5 update)

[← Back to README](../README.md)

This update covers where the app stands at the F5 Beta checkpoint, what changed since F4, and what remains before the final demo on Wed, Dec 9. The F5 deadline moved from Mon, Nov 30 to Wed, Dec 2, while F6 stays on Mon, Dec 7, leaving a five-day user testing window.

## Progress since F4

At F4 (Nov 23) the app already covered the core MVP journey: MIT Touchstone sign-in, table creation with a time window and RSVP cutoff, revocable invite links, seat claims with a FIFO waitlist, automatic cutoff freeze and table closing, dining profiles, venue polls, and Google Places lookup with OpenTable links.

Since F4, we finished the Beta build and deployed it at `seat.mit-sdg.dev`:

- **Visual design and flows.** Applied the cream, cranberry, and pumpkin palette with Fraunces and Inter typography from our [visual design study](../F3/visual-design-study/visual-design-study.md) across every page. Added status pills, seat pips, locked-in commitment states, RSVP cutoff countdowns, a progressive host flow (`HostSteps`), a two-column table layout, a "Tables I'm in" list and profile widget on the home page, and QR code invites.
- **Notifying, email invites, settings, and calendar.** Implemented `Notifying` via Brevo transactional email for `@mit.edu` invite batches (each generating a fresh invite link, with a per-table 24h RSVP reminder toggle), table status/detail updates for guests and hosts, and 24-hour deadline/event reminders, alongside `.ics` calendar attachments, "Add to calendar" links, and a `/settings` page for notification preferences synced with `preferredName`.
- **Host detail editing & group-aware venue suggestions.** Hosts can edit active table details (title, area, schedule/cutoff, venue, and notes) after creation with automatic `DETAILS_UPDATED` email notifications to seated guests. Wired Google Places nearby search into the location poll and added *"Suggest for this group"* using Gemini (with a rule-based fallback) to turn tablemates' dining profiles and notes into searches and ranked picks with explanations. Hosts can also select an MIT dining hall with a swipe policy (linking to Café Bon Appétit menus and hours), or mark a table booked by naming a venue without running a poll.

## How our plans changed

- **No restaurant booking API.** OpenTable and comparable services gate API access to established businesses, so we do not book inside the app. Hosts follow an OpenTable or restaurant link, book manually, and mark the table booked, preserving exact headcounts.
- **Authentication is settled.** We chose MIT Touchstone through Petrock over Commons login, backed by a separate `Sessioning` concept not in our F3 design.
- **Notifying uses email instead of an in-app inbox (deferred).** Rather than building an in-app notification inbox, we implemented `Notifying` with Brevo email for invites, status/detail updates, and reminders, and deferred the in-app inbox for now.
- **Venue search autocomplete in table creation is deferred.** Reusing Google Places autocomplete in `HostFlowView.vue` is deferred due to API rate/quota limit concerns (to be discussed with the team); nearby search and group suggestions remain available inside the location poll (`TablePoll.vue`).
- **Manual host confirmation instead of auto-selecting poll winners.** At cutoff, seats lock automatically, while the host explicitly sets the winning venue (closing the poll) to avoid locking in a spot on a tie or unbookable option.
- **Previously deferred features shipped in F5.** Email invites, `.ics` / Google Calendar links, LLM-generated Places suggestions, and MIT dining hall support (via swipe policies and Café Bon Appétit links instead of menu scraping) all shipped for Beta. Urgent-table flags and menu scraping remain deferred and will only be added after F6 if time permits.

## Remaining work

| Stage | Due | What we need |
|---|---|---|
| F6 User testing | Mon, Dec 7 | Sessions where participants act out the host and guest journeys on the deployed app (`seat.mit-sdg.dev`), plus usability and bug fixes in response |
| F7 Demo and report | Wed, Dec 9 | Final demo at the project fair, project report, and repo/README cleanup |

Testing sessions should run Thu, Dec 3 through Sat, Dec 5, leaving Sun, Dec 6 for fixes and the F6 write-up.

## Responsibilities

| Member | Remaining work |
|---|---|
| Hubert | User testing sessions, and `Authenticating`, `Polling`, and `Notifying` fixes from testing |
| Elijah | User testing sessions, and `Hosting`, `Reserving`, and venue suggestion fixes from testing |
| Diego | User testing sessions, and `Linking`, `Inviting`, and `Profiling` fixes from testing |

All three members will run/observe F6 testing sessions and contribute to the F7 demo and report.

## Fallback

If we run short on time during F6/F7 fixes, we cut in this order:

1. Fall back from Gemini-ranked venue picks to rule-based/manual poll options if model/API issues arise.
2. Simplify scheduled email reminders and keep only immediate status/invite emails.

The core we will not cut is an exact headcount from a shared link, with withdrawals reopening the seat on that same link.
