# Polls

## Viewing a table's poll

A signed-in participant [views a table's poll](reaction:Polls.Viewing.ViewPoll) by sending their `session` and `gathering`. Binding [current time](computation:now) (from the shared `now() : DateTime` computation declared in `design/compositions/Auth.md`), `Sessioning.current` resolves the caller to `viewer` (refusing `UNKNOWN_SESSION` when inactive, so requests never assert identity). The endpoint reads `Hosting._getDetails` for `gathering`; when no gathering exists, it refuses `NO_SUCH_TABLE`. It then checks `status` with [active table check](computation:isActiveTableStatus) (declared in `design/compositions/Profiles.md`), refusing `TABLE_INACTIVE` once the gathering is `CLOSED` or `CANCELLED`. While `OPEN`, `CONFIRMED`, or `BOOKED`, [user equality](computation:matchesUser) determines whether `viewer` is the gathering's `host` (`hosting`); when `hosting` is false, `Reserving._hasReservation` must return `reserved: true`, so non-seated and waitlisted-only users are refused `NOT_PARTICIPANT`.

For an authorized viewer on an active table, the endpoint determines `open` via [editable poll check](computation:isPollOpen) (`true` when `status` is `OPEN` or `CONFIRMED` and `confirmedVenue` is absent/blank, otherwise `false`), and keeps optional `confirmedVenue` via `whether`. It formats `options` using [poll options](former:Polls.Viewing.PollOptions) over `Polling._listOptions` for `gathering` (oldest `createdAt` first), pairing each option with `voteCount` from `Polling._getVoteCount`, `voted` from `Polling._hasVoted` for `viewer`, and `canRemove` from [removal authorization](computation:canRemovePollOption) (`true` when `hosting` is true or `proposedBy` matches `viewer`). This endpoint is read-only and re-checks `Hosting` status and `Reserving` reservation membership on every request, so withdrawn or waitlisted guests immediately lose access.

```endpoints
Polls.Viewing.ViewPoll at /api/tables/poll
```

## Proposing, voting, and removing options

Each poll-editing endpoint takes `session` and `gathering` (plus action-specific fields), binds [current time](computation:now), resolves the caller through `Sessioning.current` (`UNKNOWN_SESSION`), reads `Hosting._getDetails` (`NO_SUCH_TABLE`), enforces [active table check](computation:isActiveTableStatus) (`TABLE_INACTIVE` when `CLOSED` or `CANCELLED`), and verifies participant membership via [user equality](computation:matchesUser) against `host` or `Reserving._hasReservation` (`NOT_PARTICIPANT`). It then checks [editable poll check](computation:isPollOpen); once `status` is `BOOKED` or `confirmedVenue` is set, it refuses `POLL_CLOSED` before mutating any state.

A participant [adds a location option](reaction:Polls.Editing.AddOption) with `label`, delegating solely to `Polling.addOption` (which enforces `INVALID_OPTION`, `DUPLICATE_OPTION`, and `OPTION_LIMIT_REACHED` with no partial effect) and returning `option` only after `Polling.addOption` succeeds. A participant [votes for an option](reaction:Polls.Voting.VoteOption) with `option`, calling `Polling.castVote` (which refuses `NO_SUCH_OPTION` when `option` is missing or belongs to another scope) and returning `voted: true`. The poll is an approval vote, so a participant can vote for every option that works for them, and a vote for one option leaves their votes for the others in place. A participant [takes back a vote](reaction:Polls.Voting.ClearVote) with `option` by calling idempotent `Polling.retractVote`, which removes only their vote for that option, and returning `cleared: true`. A participant [removes an option](reaction:Polls.Editing.RemoveOption) with `option`: the endpoint reads `Polling._getOption` (refusing `NO_SUCH_OPTION` when missing or belonging to another gathering), checks [removal authorization](computation:canRemovePollOption) (`hosting` or `proposedBy` equals `viewer`, otherwise refusing `NOT_AUTHORIZED` with no state change), and calls `Polling.removeOption` (removing the option and all votes for it) before returning `removed: true`.

```endpoints
Polls.Editing.AddOption at /api/tables/poll/add
Polls.Voting.VoteOption at /api/tables/poll/vote
Polls.Voting.ClearVote at /api/tables/poll/unvote
Polls.Editing.RemoveOption at /api/tables/poll/remove
```

## Searching for venues to suggest

A participant [searches for venues near the table](reaction:Polls.Searching.SearchVenues) with `session`, `gathering`, and optional `query` text, under exactly the same checks as adding an option, so only the host and seated guests of an active table with an open poll can search. The answer is [the venues near the gathering](former:Polls.Searching.NearbyVenues): the gathering's `area` from `Hosting._getDetails` and the search text go to the [venue lookup](computation:searchVenues), which asks Google Places for up to 5 matching restaurants. Nothing is stored and no poll state changes; a result only becomes a poll option when the participant adds it through `Polls.Editing.AddOption`.

The venue lookup is a direct adapter to an outside service and not a concept, because it is inert: it adds no durable fact and makes no application decision, and a lookup that is switched off, times out, or fails answers an empty list, so the poll keeps working with typed-in options.

A participant can also [ask for venues that suit the group](reaction:Polls.Searching.SuggestVenues) with `session`, `gathering`, and `diners`, the dietary restrictions, budget tiers, and cuisines of the people on the table's roster, under the same checks. The answer is [the venues suggested for the gathering](former:Polls.Searching.GroupVenues): the gathering's `title` and `area` from `Hosting._getDetails` and the `diners` go to the [group suggestion](computation:suggestVenues), which writes up to 3 restaurant searches for the group, runs each through the venue lookup, and answers the `queries` it used with the venues that suit the group best. When a language model is configured, the model plays two parts, following the class pattern of an agent that is asked a question and whose answer the app then checks and uses. First it writes the searches from the table's preferences, and then it picks up to 4 of the places those searches found, best first, with a one-sentence reason for each that names the needs it covers. The app keeps only picks that were among the places found, so the model can reorder and explain results but never invent a place. Without a model, or when its answer is unusable, the searches come from a fixed rule (the most named cuisines, every dietary need at the table, and "cheap" when every stated budget is low) and the top 2 places from each search come back in search order without reasons, so the feature works without a model.

The model sees only the gathering's title and area, the diners' tags and cuisines, and the found places' names, kinds, and addresses, never who the diners are. The title, cuisines, and place names are passed as data and the prompt says so, which limits what a hostile title or cuisine can do to the answer, and anything the model returns is filtered the same way regardless.

The `diners` come from the caller, who already sees the same preferences on the roster, and not from `Profiling`, because a composition has no way to gather one row per seated guest into a single computation input. They only shape search text, and the computation drops anything that is not a known dietary tag, a known budget tier, or a short cuisine name before using them, so a caller can change their own suggestions and nothing else.

```endpoints
Polls.Searching.SearchVenues at /api/tables/poll/search
Polls.Searching.SuggestVenues at /api/tables/poll/suggest
```

## Selecting a confirmed venue from the poll

A signed-in host [chooses a poll option as the confirmed venue](reaction:Polls.Venue.ChooseVenue) by sending `session`, `gathering`, and `option`. Binding [current time](computation:now), `Sessioning.current` resolves the caller to `viewer` (`UNKNOWN_SESSION`), and `Hosting._getDetails` reads `gathering` (`NO_SUCH_TABLE`). Using [user equality](computation:matchesUser), `viewer` must match the gathering's `host` (`NOT_HOST` otherwise). The endpoint checks [active table check](computation:isActiveTableStatus) (`TABLE_INACTIVE` for `CLOSED` or `CANCELLED`) and [editable poll check](computation:isPollOpen) (`POLL_CLOSED` when `BOOKED` or `confirmedVenue` is already set). It then reads `Polling._getOption` for `option` (refusing `NO_SUCH_OPTION` if missing or in another gathering) and invokes `Hosting.setVenue` with `gathering` and the option's `label`, returning `confirmedVenue` only after `Hosting.setVenue` commits. Under the venue selection from poll obligation, `Polling` is only read and not mutated: if `Hosting.setVenue` refuses (for example `CANNOT_SET_VENUE` on a concurrent status transition) before acknowledgement, neither `Hosting` nor `Polling` changes; once `Hosting.confirmedVenue` commits, subsequent poll mutations observe `confirmedVenue` via [editable poll check](computation:isPollOpen) and refuse `POLL_CLOSED`.

```endpoints
Polls.Venue.ChooseVenue at /api/tables/poll/choose-venue
```

## Clearing votes when a seated guest withdraws

When `Reserving.cancel` completes for `(resource, user)`, an internal reaction [clears the cancelling guest's poll votes](reaction:Polls.Clearing.ClearVoteOnSeatCancel) by calling `Polling.clearVote` with `scope: resource` and `voter: user`, which removes every vote the guest holds in that poll. Under the seat withdrawal vote cleanup obligation, this closing reaction runs synchronously inside the withdrawal flow after `Reserving.cancel` commits and before the enclosing `Tables.Joining.WithdrawTable` endpoint acknowledges. If `Polling.clearVote` fails after `Reserving.cancel` commits, `Reserving.cancel` and any FIFO waitlist promotion are not compensated or rolled back; during that false interval, the withdrawn guest already loses poll view/edit access via `Reserving._hasReservation` while their prior votes remain in `Polling` tallies. `Polling.clearVote` is idempotent with retry identity `(resource, user)`, and retry by `(resource, user)` (or later option removal or poll closure) is the operational recovery limit.

Shared computations [current time](computation:now) (from `design/compositions/Auth.md`) and [active table check](computation:isActiveTableStatus) (from `design/compositions/Profiles.md`) are reused without redeclaration.

```computations
matchesUser(a: String, b: String) : Flag
  Returns true when user identifiers a and b are equal, otherwise false.

isPollOpen(status: String, confirmedVenue?: String) : Flag
  Returns true when status is OPEN or CONFIRMED and confirmedVenue is absent or blank after trimming, otherwise false.

searchVenues(query?: String, area: String) : VenueList
  Returns up to 5 venues from Google Places matching query near area, or restaurants in general when query is blank. Results are biased toward a 3 km circle around MIT, and the area "On campus" is searched as the MIT campus in Cambridge. Returns an empty list when no API key is configured, area is blank, or the lookup fails.

suggestVenues(title: String, area: String, diners?: DinerList, existingOptions?: OptionLabels) : (queries: QueryList, venues: VenueList)
  Returns up to 3 restaurant searches suited to the diners' dietary restrictions, budget tiers, cuisines, and notes, and venues near area that suit the group while excluding candidates matching existingOptions. With a language model, the model writes the searches and picks up to 4 of the fresh found venues, best first, each with a short reason; picks that were not found are dropped. Without one, the searches come from a fixed rule and the top 2 fresh venues of each search are returned without repeats or reasons. Unknown tags and oversized entries in diners are ignored. Never fails: an unreachable model or an unusable answer falls back to the fixed rule.

canRemovePollOption(hosting: Flag, proposedBy: String, viewer: String) : Flag
  Returns true when hosting is true or proposedBy equals viewer, otherwise false.
```
