# User testing task list (F6, draft)

[← Back to README](../README.md)

This is a draft of the task list for our two user testing sessions. It follows the P5 protocol, so each task has a title, a goal written for the participant, and our rationale for including it. The tasks walk through every feature of the app once, with hosting first and joining second, because hosting is the harder flow and we want the participant to meet it without having seen a table page before. We do not expect the tasks to fill the whole session, so the remaining time goes to the debrief.

The app is prepopulated as described in [seed-data.md](seed-data.md). Both sessions are run by one team member, who is the only facilitator. The facilitator hosts the three seeded tables from their own account, reads each goal aloud to the participant, and also plays the other guest from a phone when a task needs one. With only the facilitator and the participant signed in, we cannot fill a table, so the waitlist is the one feature these sessions do not cover.

## Before the session

- The three seeded tables are in the states listed in the seed data, and their invite links are ready to paste.
- The participant uses their own MIT Touchstone account on a laptop, with their phone nearby for the QR code.
- The facilitator asks for consent to record audio, explains that we are testing the app and not them, and asks them to think aloud.
- The facilitator steps in only if the participant has made no progress for about two minutes, or if a bug blocks the task. In either case they note it before helping.

## Hosting tasks

| # | Title | Goal given to the participant | Rationale |
|---|---|---|---|
| 1 | Set up your dining profile | Sign in, then tell the app what you can and like to eat, as you would want people you are having dinner with to know. | This covers Touchstone sign-in and Profiling. It comes first because later tasks show the profile to tablemates and feed it into restaurant suggestions. We want to see whether the participant understands who will be able to see it. |
| 2 | Host a dinner | You are staying on campus for the first weekend of winter break and want a small dinner with one or two other people that Saturday. You have a couple of restaurants in mind, but you would rather let the group decide. Set that up. | This is the core Hosting flow, which is five steps with a time window, an RSVP cutoff, a seat count, and a venue choice. We want to see whether the cutoff and the "including you" seat count make sense, and whether the participant finds the option to start a poll with their own ideas. |
| 3 | Invite people | Get the invitation out to two different groups, in a way that lets you tell them apart later. Then invite the facilitator by email, and open the invitation on your phone without typing anything. | This covers Linking and Inviting, which means labeled links, copying, the QR code, and personalized email invites. Once the links are out, the facilitator claims a seat from their phone, which sets up the next tasks. |
| 4 | See who is coming | Find out how many people are coming and whether any of them have dietary needs you should plan around. | This tests the seat count as the headline of the table page and the tablemate roster. It depends on task 3, as the roster is empty until a guest is seated. |
| 5 | Pick the restaurant | Find a place that works for everyone at the table, and make it the final choice. | This covers Polling together with the venue lookup, so it includes "Find restaurants nearby", "Suggest for this group", voting, and setting the venue. We want to see whether the participant trusts the suggestions and whether the warning that setting a venue cannot be undone is clear. |
| 6 | Change the plan | You need to start half an hour later, and you want everyone to know where to meet. Update the dinner. | Editing details is a recent addition, and we have not watched anyone find it. We also want to see whether the participant expects guests to be told about the change. |
| 7 | Shut off a link | One of your links was forwarded to people you do not know. Make sure nobody else can use it, without affecting the other group. | This tests revoking a single link, which is the reason links have labels in the first place. The facilitator then opens the dead link to confirm it no longer works. |
| 8 | Lock it in | You are happy with the group. Do whatever is needed so that your guests know the dinner is really happening and where, and put it on your own calendar. | This covers confirming, the OpenTable link, marking the table booked, and the calendar download. Communicating commitment is the main goal of our visual design, so we want to see whether the participant can tell the difference between open, confirmed, and booked. |
| 9 | Host and cancel a dining hall meal | You also want to eat with people at a dining hall on Sunday, and your guests should bring their own swipes. Set it up, then decide you cannot make it after all and call it off. | This is the other branch of the venue step, with a dining hall and a swipe policy, and it is the only task that cancels a table. It is a second pass through the create flow, so we can see how much faster it goes. |

## Joining tasks

| # | Title | Goal given to the participant | Rationale |
|---|---|---|---|
| 10 | Join a dinner from a link | A friend posted this link in your dorm chat (Table 1). Decide whether you want to go, and if so, get a seat. Then tell us how sure you are that this dinner will happen. | This is the guest's first contact with the app, and it tests Reserving from the guest side. The question at the end checks whether the page communicates that the host has not confirmed yet. |
| 11 | Have a say in where to eat | The group has not picked a place yet. Make your preference count, and add a place of your own if none of the options suit you. | This tests the poll as a guest, which differs from task 5 because the participant can vote and add options but cannot set the venue. It depends on task 10, as only seated guests can use the poll. |
| 12 | Join a dining hall meal | Here is another link (Table 2). Work out whether you would need your own meal plan to go, and get a seat if you want one. | This tests how a dining hall table reads to a guest, in particular the swipe policy, which is the detail a guest most needs before committing. It is a second claim, so we can also see whether the participant now trusts the "Claim my seat" step. |
| 13 | Read a locked table | Here is a third link (Table 3). Without us telling you anything, explain what is going on with this dinner and whether you could still join. | This table is booked and past its cutoff with seats still empty. It tests whether the status labels and the lock explain themselves to someone who was not part of the table. |
| 14 | Back out and tidy up | Your plans changed and you cannot make the hot pot dinner. Free your spot for someone else. Then find everything you are hosting or attending in one place, and stop the app from emailing you reminders. | This covers giving up a seat, the home page with "Your tables" and "Tables I'm in", and notification settings. It comes last because the home page is only worth looking at once the participant has several tables. |

## Debrief

The facilitator asks what the participant expected to happen at the moments where they hesitated, what they would be nervous about if they were hosting for strangers, how they would describe the difference between a confirmed and a booked table, and whether they would use this over a group chat.
