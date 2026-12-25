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

The first server start creates `server/logix.sqlite` and seeds it from the
server-only `server/questions.json`. The local database and its journal files
are ignored by Git. Remove the database file to recreate the seeded database.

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

## Validation

```bash
npm test
npm run lint
npm run build
```
