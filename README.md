# Seat at the Table

Seat at the Table helps people in a trusted community, like a dorm, class, or lab, share a meal with people outside their close friends. A host opens a table and shares one link, guests commit to seats, and the group votes on where to eat, with suggestions drawn from everyone's dining profiles. We built it as our 6.1040 team project.

- [Live app](https://seat.mit-sdg.dev/) (MIT Touchstone login required)
- [Demo video](https://www.youtube.com/watch?v=GLB5kctb27s)

## Milestones

| Milestone | Deliverables |
| --- | --- |
| F2: Problem framing | [Problem framing](F2/problem-framing.md) |
| F3: Concept design | [User journey](F3/user-journey.md), [concept design](F3/concept-design.md), [design summary](F3/design-summary.md), [visual design study](F3/visual-design-study/visual-design-study.md) ([slides](F3/visual-design-study/visual-design-study.pptx), [PDF](F3/visual-design-study/visual-design-study.pdf)), [development plan](F3/development-plan.md) |
| F4: Alpha | [Demo video](https://www.youtube.com/watch?v=HpyiHsR-SRs) |
| F5: Beta | [Development plan](F5/development-plan.md), [visual design study](F5/visual-design-study-f5.pdf), [demo video](https://www.youtube.com/watch?v=GLB5kctb27s) |
| F6: User testing | [Task list](F6/task-list.md), [seed data](F6/seed-data.md), [study report 1](F6/study-report-1.md) ([transcript](F6/study-1-transcript.md)), [study report 2](F6/study-report-2.md) ([transcript](F6/study-2-transcript.md)), [lessons](F6/lessons.md) |
| F7: Final report | [Project report](F7/report.md) |

## Code

The app is built on the class sync engine with Bun, MongoDB, and a Vue frontend.

| Path | What is there |
| --- | --- |
| [design/](design/) | Concept and composition specs that the sync engine checks |
| [src/concepts/](src/concepts/) | Concept implementations, registered in [src/concepts.ts](src/concepts.ts) |
| [src/compositions/](src/compositions/) | Compositions that coordinate the concepts |
| [src/venues/](src/venues/) | Outside lookups (Google Places, Gemini, and OpenTable links) |
| [web/](web/) | Vue frontend |
| [tests/](tests/) | Tests, which run on an in-memory MongoDB |
| [scripts/seed.ts](scripts/seed.ts) | Seeds the app with the F6 user testing data |
| [generated/](generated/) | Sync engine output (`bun run generate`), not edited by hand |

## Running it

Copy `.env.example` to `.env`, which is set up for local development with test login turned on. Every external key is optional, and the tests need no database setup.

```bash
bun install
```

```bash
bun test
```

```bash
bun run check && bun run check:design
```

```bash
bun run build:web && bun run start
```

| Variable | Service | Without it |
| --- | --- | --- |
| `GOOGLE_PLACES_API_KEY` | Google Places API (New), for restaurant search on location polls | Venue searches return no results |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Google Gemini, for "Suggest for this group" on location polls | Suggestions fall back to rule-based searches |
| `PETROCK_CLIENT_ID`, `PETROCK_CLIENT_SECRET`, `PETROCK_AUTHORITY`, `PETROCK_REDIRECT_URI` | MIT Touchstone login through Petrock OIDC | Set `NODE_ENV=development` and `ENABLE_TEST_LOGIN=true` to use test login |
| `BREVO_API_KEY`, `SENDER_EMAIL`, `SENDER_NAME`, `PUBLIC_APP_URL` | Brevo, for invite, status, and reminder emails | Emails are skipped |
| `MONGODB_URI`, `MONGODB_DB` | MongoDB for `bun run start` | Defaults to a local MongoDB |
