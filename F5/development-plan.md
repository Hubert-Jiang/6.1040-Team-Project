# Development plan (F5 update)

[← Back to README](../README.md)

This update covers where the app stands at the Beta checkpoint, what changed from the [F3 plan](../F3/development-plan.md), and what remains before the final demo on Wed, Dec 9. The F5 deadline moved from Mon, Nov 30 to Wed, Dec 2, while F6 stays on Mon, Dec 7, so the user testing window is now five days instead of seven.

## Progress since F4

At the Alpha (Nov 23) the app already covered most of the MVP journey. A host signs in through MIT Touchstone, creates a table with a time window, area, seat count, and RSVP cutoff, and shares one or more revocable links. Guests open a link, sign in if needed, and claim a seat, with a FIFO waitlist once the table is full. Seats freeze at the cutoff, and tables close automatically once they expire or end. Tablemate dining profiles, venue polls for tables without a pre-selected restaurant, and a Google Places lookup with OpenTable links were also in place.

Since F4, our focus has been the Beta requirements that the Alpha did not meet.

- **Visual design.** Our TA mentor stressed that the interface should feel cohesive and should communicate commitment, so that a guest can tell at a glance whether a table is locked in. We are applying the palette and type from our [visual design study](../F3/visual-design-study/visual-design-study.md) across every page. The page is cream with cranberry for actions and pumpkin for highlights. Headings use Fraunces Soft and the interface uses Inter. Every table status (open, waitlist, confirmed, booked, closed, cancelled) gets its own labeled color, and the seat count is the headline of each table page.
- **Testing our own build.** We are walking through both user journeys on the deployed app ourselves so that F6 sessions surface real usability problems rather than obvious bugs.

## How our plans changed

- **No restaurant booking API.** OpenTable and comparable services only grant API access to established businesses through a selective process, so we cannot book tables from inside the app. Hosts instead follow an OpenTable or restaurant link, book the table themselves, and then mark the table booked. This makes the last step less seamless than we originally pitched, but it keeps the exact headcount, which is the core promise of the app. The venue lookup itself still works through Google Places.
- **Authentication is settled.** We chose MIT Touchstone through Petrock over Commons login. Sessions are handled by a separate `Sessioning` concept, which was not in our F3 design.
- **Notifying is still unbuilt.** It is the one concept from F3 without an implementation. Step 6 of the user journey depends on it, since that is where seated guests get a reminder to release their seat and the host gets a reminder to confirm. We are building it as the in-app inbox from our F3 fallback, which shows a member their updates and reminders when they open the app, rather than sending email or push notifications.
- **Smaller ideas we deferred.** Invites by email, calendar invites for confirmed tables, marking a table as urgent, scraping dining hall menus, and generating Places search strings with an LLM all came up in mentor meetings. None of them are needed for the user journeys, so they wait until after F6 and only happen if time remains.

## Remaining work

| Stage | Due | What we need |
|---|---|---|
| F5 Beta | Wed, Dec 2 | Notifying implemented and wired into the cutoff and seat release reactions, the visual design applied to every page, updated designs, the deployed app running the submitted commit, and a narrated screen recording |
| F6 User testing | Mon, Dec 7 | Sessions where participants act out the Noah and Alice journeys on the deployed app, and the fixes we make in response |
| F7 Demo and report | Wed, Dec 9 | Final demo at the project fair, the project report, and cleanup of the repo and README |

Participants should be scheduled now, before the Beta is finished, so that sessions can run Thu, Dec 3 through Sat, Dec 5 and leave Sunday for fixes and the write-up.

## Responsibilities

| Member | Remaining work |
|---|---|
| Hubert | Visual design pass, and Notifying |
| Elijah | Visual design pass, and Hosting and Reserving fixes that come out of testing |
| Diego | Visual design pass, and Linking, Inviting, and Profiling fixes that come out of testing |

All three of us are working on the visual design until the Beta. Everyone also tests the flows that touch their own concepts before Wed, Dec 2.

## Fallback

If we run short on time before F6, we cut in this order.

1. Drop scheduled reminders from Notifying and keep only immediate updates, such as a guest being promoted off the waitlist.
2. Simplify the venue poll to host-entered options only, without the Places lookup.

The core we will not cut is an exact headcount from a shared link, with withdrawals reopening the seat on that same link.
