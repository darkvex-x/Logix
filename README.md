# LOGIX

LOGIX is a reasoning practice app. **Crux** is its question library and quiz
experience. The frontend is React/Vite; question records and answer checking
are handled by an Express API backed by SQLite.

## Requirements and setup

- Node.js 22 or later
- npm

```bash
npm install
npm run dev
```

Development starts the API on `http://localhost:3000` and Vite on
`http://localhost:5173`. Open the Vite URL; its `/api` requests are proxied to
the API so quiz cookies remain same-origin from the browser's perspective.

The first server start creates `server/logix.sqlite`, seeds the Crux quiz from
`server/questions.json`, and seeds Logix Lab from `server/challenges.json`.
Schema changes are applied additively; existing quiz attempts and challenge
progress are preserved. The local database and its journal files are ignored
by Git.

## Production

```bash
npm run build
npm start
```

The server listens on port 3000 by default (override with `PORT`) and serves
the built `dist` app, including the SPA fallback, when the build exists.

## API and answer visibility

`GET /api/categories` exposes category names and aggregate counts only. The
Crux Categories view does not download question prompts or options. When the
Bookmarks view is opened, it sends saved IDs to `POST /api/bookmarks` as
`{"ids":[1,2]}`; the endpoint accepts at most 100 positive integer IDs per
request and returns matching records only, with their question, correct answer,
explanation, category, and points. Missing IDs are omitted.

`POST /api/quizzes` starts a server-ordered attempt, returns that attempt's
question prompts/options, and sets an HttpOnly, SameSite cookie. Submit one
selected option per question through
`POST /api/quizzes/:quizId/answers`; skipped questions remain unanswered until
the final review. `GET /api/quizzes/current` restores the attempt owned by that
cookie, including feedback only for submitted questions, or the latest finished
review. `POST /api/quizzes/:quizId/finish` calculates and stores results; repeat
finish requests return the same review.

The browser stores only the active question index, elapsed time, and
unsubmitted selections in local storage, keyed to the attempt ID. Submitted
feedback and completed reviews are restored from the server.

Correct answers and explanations are stored only in the server database and
are not part of the frontend source or public category response. They are
returned as answer feedback after submission, in the finished quiz result, or
for IDs explicitly requested by the bookmarks endpoint. Bookmarks are stored
in the browser, so the server cannot verify that IDs are actually bookmarked;
the endpoint is not an access-control boundary. Since there is no user
authentication, a determined user can inspect application behavior or request
other question IDs. The per-attempt cookie prevents answer submissions from
being replayed within the same attempt; it is not a substitute for
authenticated identity.

## Logix Lab and mock interviews

Logix Lab stores challenge drafts, submissions, self-assessments, bookmarks,
and timed interview sessions under an HttpOnly anonymous browser-session
cookie. This is not account authentication and does not synchronize progress
across browsers or devices. The legacy quiz uses a separate per-attempt cookie;
its attempts are intentionally not attributed to Logix Lab analytics.

Challenge analytics distinguish deterministic multiple-choice accuracy from
open-ended rubric self-ratings. Recommendations use submitted attempts and do
not automatically score written reasoning. Mock interviews offer 15-, 30-,
and 45-minute sessions with three ordered questions, follow-ups, and new
constraints. Open-ended answers are self-assessed; submitted code is never
executed. Research-inspired prompts are original LOGIX content, not
company-reported interview questions.

### Content review workflow

Challenge content can be validated, exported, staged, reviewed, and published
without editing the live database by hand:

```bash
npm run content:validate -- server/challenges.json
npm run content:export -- loop-boundary server/loop-boundary.json
npm run content:stage -- path/to/proposed-challenges.json
npm run content:queue
npm run content:review -- loop-boundary 2 approve "Reviewed for correctness"
npm run content:publish -- loop-boundary 2
```

Staging imports new questions as unpublished drafts and existing question
changes as pending revisions. Every revision must be explicitly approved
before publishing. Publishing creates a content snapshot so existing attempts
continue to use the version they started with. For an existing challenge,
include only the proposed changes and increment its version by one;
`content:export` provides a starting JSON record. It prints JSON to the
terminal when no output file is supplied; when a file is supplied it will not
overwrite an existing file.

## Validation

```bash
npm test
npm run lint
npm run build
```
