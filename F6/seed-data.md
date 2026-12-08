# Seed data for user testing (F6)

[← Back to README](../README.md)

This is the data we put into the deployed app before each session, so that the participant lands in an app that already has dinners in different states. Each session has one facilitator, so everything is created through the app with the facilitator's own account, which hosts all three tables. The app allows three active tables per host, so the facilitator should have no other active tables beforehand. The dates assume sessions on Mon, Dec 7. If a session slips, we shift every date by the same number of days.

## Dining profile

The facilitator saves this profile on their account, so that the roster and "Suggest for this group" have something to work with next to the participant's own profile.

| Dietary restrictions | Budget | Max travel | Cuisines | Notes |
|---|---|---|---|---|
| Vegetarian | Budget ($) | 15 min | Indian, Thai, Mediterranean | Fine with eggs and dairy, mild spice please |

## Tables

The participant reaches these three tables through invite links that the facilitator pastes to them during the joining tasks. Each one shows a different stage of commitment.

### Table 1: open, with a venue poll

| Field | Value |
|---|---|
| Event name | Last day of classes hot pot |
| General area | Central Square |
| Starts | Wed, Dec 9 at 6:30 PM, 2 hrs |
| Need RSVPs by | 1 day before (Tue, Dec 8 at 6:30 PM) |
| Seats | Table of 6 (5 guest spots + host) |
| Venue | Not yet, decide together |
| Starting poll options | Happy Lamb Hot Pot, Dumpling House, Five Spices House |
| Additional details | Everyone pays for their own, probably $25 to $30 each. Meet in Lobby 7 at 6:10 and we walk over together. |
| First invite link label | Simmons group chat |
| Votes before the session | The host votes for Happy Lamb Hot Pot |

### Table 2: dining hall, with the host swiping guests in

| Field | Value |
|---|---|
| Event name | Reading period brunch at Maseeh |
| General area | On campus |
| Starts | Sat, Dec 12 at 11:00 AM, 1 hr |
| Need RSVPs by | 1 day before (Fri, Dec 11 at 11:00 AM) |
| Seats | Table of 3 (2 guest spots + host) |
| Venue | Yes, I have a spot. Dining hall, Maseeh Hall |
| Who pays the swipe | Host swipes you in |
| Additional details | I have guest swipes to use up before break. Meet at the Maseeh front desk at 11. |
| First invite link label | Floor chat |

### Table 3: booked and locked

| Field | Value |
|---|---|
| Event name | Finals send-off pizza |
| General area | Kendall Square |
| Starts | Tue, Dec 8 at 7:00 PM, 1.5 hrs |
| Need RSVPs by | Custom, a few minutes after the table is created |
| Seats | Table of 4 (3 guest spots + host) |
| Venue | Yes, I have a spot. Restaurant, Area Four |
| Additional details | Booked for 7:00 under the host's name. We are splitting pizzas, about $20 each. |
| First invite link label | Lab Slack |

The facilitator confirms this table and marks it booked right after creating it. Once the custom cutoff passes, the page shows Booked and Locked with seats still empty, which is the state we want the participant to interpret.

## Reset between sessions

- Seats that the first participant kept on Table 1 or Table 2 simply show as taken for the second participant, which is fine.
- Table 3 closes on its own after Tue, Dec 8 at 8:30 PM, so a session after that needs it recreated with a later date.
- The tables the first participant hosted stay in the app. They are only visible to that participant and the facilitator who joined them, so they do not affect the second session.

## What the participant creates

The hosting tasks give the participant a goal and let them choose their own wording. We keep these values ready in case they ask for an example.

| Field | Value |
|---|---|
| Event name | First night of break dinner |
| General area | Central Square |
| Starts | Sat, Dec 19 at 6:00 PM, 1.5 hrs |
| Need RSVPs by | 1 day before |
| Seats | Table of 2 or 3, since the facilitator is the only guest who joins during the session |
| Starting poll options | Saloniki Greek, Pepper Sky's Thai |
| Additional details | Everyone pays for their own. Meet outside the Student Center at 5:40. |
| Invite link labels | Dorm group chat, Club Slack |

For the dining hall table that the participant creates and then cancels, an example is "Sunday dinner at Simmons" on Sun, Dec 13 at 6:00 PM, 1 hr, at Simmons Hall with "Bring your own swipe".
