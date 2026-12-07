# Seed data for user testing (F6)

[← Back to README](../README.md)

This is the data we enter into the deployed app before each session, so that the participant lands in an app that already has dinners in different states. Everything here can be entered through the app itself with our three accounts, which we call A, B, and C below, so no database script is needed. The dates assume sessions on Mon, Dec 7. If a session slips, we shift every date by the same number of days.

## Dining profiles

Each of us saves one of these profiles on our own account, so that the roster and "Suggest for this group" have real differences to work with.

| Account | Dietary restrictions | Budget | Max travel | Cuisines | Notes |
|---|---|---|---|---|---|
| A | Vegetarian | Budget ($) | 15 min | Indian, Thai, Mediterranean | Fine with eggs and dairy, mild spice please |
| B | Halal, Shellfish-free | Budget ($), Moderate ($$) | 20 min | Mediterranean, Korean, Chinese | Halal chicken or vegetarian dishes both work |
| C | Gluten-free, Nut-free | Moderate ($$) | 10 min | Japanese, Mexican, American | Tree nut allergy is serious, so I check menus ahead |

## Tables

The participant reaches these three tables through invite links that we paste to them during the guest tasks. Each one shows a different stage of commitment.

### Table 1: open, with a venue poll

| Field | Value |
|---|---|
| Host | A |
| Event name | Last day of classes hot pot |
| General area | Central Square |
| Starts | Wed, Dec 9 at 6:30 PM, 2 hrs |
| Need RSVPs by | 1 day before (Tue, Dec 8 at 6:30 PM) |
| Seats | Table of 6 (5 guest spots + host) |
| Venue | Not yet, decide together |
| Starting poll options | Happy Lamb Hot Pot, Dumpling House, Five Spices House |
| Additional details | Everyone pays for their own, probably $25 to $30 each. Meet in Lobby 7 at 6:10 and we walk over together. |
| First invite link label | Simmons group chat |
| Seated before the session | B and C, so the page reads 3 of 6 |
| Votes before the session | A and B for Happy Lamb Hot Pot, C for Dumpling House |

### Table 2: full, so the next person joins the waitlist

| Field | Value |
|---|---|
| Host | B |
| Event name | Reading period brunch at Maseeh |
| General area | On campus |
| Starts | Sat, Dec 12 at 11:00 AM, 1 hr |
| Need RSVPs by | 1 day before (Fri, Dec 11 at 11:00 AM) |
| Seats | Table of 3 (2 guest spots + host) |
| Venue | Yes, I have a spot. Dining hall, Maseeh Hall |
| Who pays the swipe | Host swipes you in |
| Additional details | I have guest swipes to use up before break. Meet at the Maseeh front desk at 11. |
| First invite link label | Floor chat |
| Seated before the session | A and C, so the page reads 3 of 3 |

During the session, C gives up their seat on this table once the participant is on the waitlist, which should promote the participant.

### Table 3: booked and locked

| Field | Value |
|---|---|
| Host | C |
| Event name | Finals send-off pizza |
| General area | Kendall Square |
| Starts | Tue, Dec 8 at 7:00 PM, 1.5 hrs |
| Need RSVPs by | Custom, about 15 minutes after the table is created |
| Seats | Table of 4 (3 guest spots + host) |
| Venue | Yes, I have a spot. Restaurant, Area Four |
| Additional details | Booked for 7:00 under the host's name. We are splitting pizzas, about $20 each. |
| First invite link label | Lab Slack |
| Seated before the session | A and B, so the page reads 3 of 4 |

After A and B claim their seats, C confirms the table and marks it booked. Once the custom cutoff passes, the page shows Booked and Locked with one seat still empty, which is the state we want the participant to interpret.

## Reset between sessions

- C claims a seat on Table 2 again, so it is full for the next participant.
- The first participant's seat on Table 1 should already be given up by the last task. If it is not, the page simply reads 4 of 6, which is fine.
- Table 3 closes on its own after Tue, Dec 8 at 8:30 PM, so a session after that needs it recreated with a later date.
- The tables the first participant hosted stay in the app. They are only visible to that participant, so they do not affect the second session.

## What the participant creates

The hosting tasks give the participant a goal and let them choose their own wording. We keep these values ready in case they ask for an example, and we use them ourselves if we need to demo.

| Field | Value |
|---|---|
| Event name | First night of break dinner |
| General area | Central Square |
| Starts | Sat, Dec 19 at 6:00 PM, 1.5 hrs |
| Need RSVPs by | 1 day before |
| Seats | Table of 3, so that two of us can fill it during the session |
| Starting poll options | Saloniki Greek, Pepper Sky's Thai |
| Additional details | Everyone pays for their own. Meet outside the Student Center at 5:40. |
| Invite link labels | Dorm group chat, Club Slack |

For the dining hall table that the participant creates and then cancels, an example is "Sunday dinner at Simmons" on Sun, Dec 13 at 6:00 PM, 1 hr, at Simmons Hall with "Bring your own swipe".
