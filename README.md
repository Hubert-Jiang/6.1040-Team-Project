# 6.1040 Team Project

## F2
- [Problem Framing](F2/problem-framing.md)

## F3
- [User Journey](F3/user-journey.md)
- [Concept Design](F3/concept-design.md)
- [Design Summary](F3/design-summary.md)
- [Visual Design Study](F3/visual-design-study/visual-design-study.md) ([slides](F3/visual-design-study/visual-design-study.pptx), [PDF](F3/visual-design-study/visual-design-study.pdf))
- [Development Plan](F3/development-plan.md)

## F4
- [Demo Video](https://www.youtube.com/watch?v=HpyiHsR-SRs)

## F5
- [Live App](https://seat.mit-sdg.dev/) (MIT Touchstone login required)
- [Development Plan](F5/development-plan.md)
- [Visual Design Study](F5/visual-design-study-f5.pdf)
- [Demo Video](https://www.youtube.com/watch?v=GLB5kctb27s)

## F6
- [Task List (draft)](F6/task-list.md)
- [Seed Data](F6/seed-data.md)
- [Study Report 1](F6/study-report-1.md)
- [Study 1 Transcript](F6/study-1-transcript.md)
- [Study Report 2](F6/study-report-2.md)
- [Study 2 Transcript](F6/study-2-transcript.md)
- [Lessons](F6/lessons.md)

## App

The app is built on the class sync engine with Bun and MongoDB. The concept specs the engine checks are in `design/concepts/`, their implementations are in `src/concepts/` and registered in `src/concepts.ts`, and the outside lookups (Google Places, Gemini, and OpenTable links) are in `src/venues/`. The tests run on an in-memory MongoDB, so they need no external database setup.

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

### Environment Variables & External Services (`.env` / `.env.example`)

Copy `.env.example` to `.env` when running locally. All external service keys are optional for local development and testing (the app degrades gracefully when omitted):

- **`GOOGLE_PLACES_API_KEY`** (**Google Places API (New)**): Powers nearby restaurant search and venue candidate lookups on location polls. Without it, venue searches return no results.
- **`GEMINI_API_KEY`** (and optional **`GEMINI_MODEL`**) (**Google Gemini API**): Powers *"Suggest for this group"* on location polls by turning everyone's dining profiles (dietary restrictions, budgets, cuisines, and notes) into searches and ranked picks with explanations. Without it, suggestions fall back to rule-based searches.
- **`PETROCK_CLIENT_ID`**, **`PETROCK_CLIENT_SECRET`** (with **`PETROCK_AUTHORITY`** and **`PETROCK_REDIRECT_URI`**) (**MIT Touchstone / Petrock OIDC**, `petrock.mit.edu`): Authenticates MIT users in production. For local development without Petrock credentials, set `NODE_ENV=development` and `ENABLE_TEST_LOGIN=true`.
- **`BREVO_API_KEY`** (with **`SENDER_EMAIL`**, **`SENDER_NAME`**, and optional **`PUBLIC_APP_URL`**) (**Brevo Transactional Email API**): Sends personalized `@mit.edu` invite emails (with `.ics` calendar attachments and Google Calendar links), table status updates, and 24-hour deadline/event reminders. Without it, outbound emails are skipped.
- **`MONGODB_URI` / `MONGODB_DB`** (**MongoDB**): Database connection for `bun run start` (defaults to local MongoDB; `bun test` uses an in-memory MongoDB instance).
