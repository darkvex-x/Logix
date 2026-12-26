import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApp } from "../server/app.js";
import {
  importChallengeCatalog,
  readChallengeCatalog,
  reviewChallengeRevision,
  publishChallengeRevision,
} from "../server/challenge-content.js";
import { createDatabase } from "../server/db.js";
import { fileURLToPath } from "node:url";

let server;
let baseUrl;
let db;

before(async () => {
  db = createDatabase(":memory:");
  server = createApp(db).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  db.close();
});

async function request(path, options = {}) {
  return fetch(`${baseUrl}${path}`, options);
}

async function startQuiz(body = {}) {
  const response = await request("/api/quizzes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const cookie = response.headers.get("set-cookie").split(";")[0];
  return { response, cookie, payload: await response.json() };
}

function sessionCookie(response) {
  return response.headers.get("set-cookie").split(";")[0];
}

async function jsonRequest(path, cookie, body, method = "POST") {
  return request(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

test("public category catalog contains aggregates, not question content", async () => {
  const response = await request("/api/categories");
  const categories = await response.json();
  assert.equal(response.status, 200);
  assert.ok(categories.length > 0);
  assert.deepEqual(Object.keys(categories[0]).sort(), [
    "name",
    "points",
    "questionCount",
  ]);
  assert.ok(categories.every((category) => !("levels" in category)));
  assert.ok(categories.every((category) => !("difficulty" in category)));
  assert.equal("question" in categories[0], false);
  assert.equal("options" in categories[0], false);
  assert.equal("correctAnswer" in categories[0], false);
  assert.equal("explanation" in categories[0], false);
  assert.equal((await request("/api/questions")).status, 404);
});

test("current attempt is empty without an owned session", async () => {
  const response = await request("/api/quizzes/current");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { attempt: null });
});

test("current attempt chooses the newest attempt when start times match", async () => {
  const first = await startQuiz({ category: "Number Series" });
  const second = await startQuiz({ category: "Number Series" });
  db.prepare(
    "UPDATE quiz_attempts SET started_at = ? WHERE id IN (?, ?)",
  ).run("2026-01-01 12:00:00", first.payload.quizId, second.payload.quizId);

  const response = await request("/api/quizzes/current", {
    headers: { Cookie: second.cookie },
  });
  const { attempt } = await response.json();
  assert.equal(attempt.quizId, second.payload.quizId);
});

test("current attempt restores submitted feedback but hides answers for unanswered questions", async () => {
  const { cookie, payload } = await startQuiz({ random: true });
  const firstQuestion = payload.questions[0];
  const answer = await request(`/api/quizzes/${payload.quizId}/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      questionId: firstQuestion.id,
      selectedOption: firstQuestion.options[0],
    }),
  });
  assert.equal(answer.status, 200);

  const restoredResponse = await request("/api/quizzes/current", {
    headers: { Cookie: cookie },
  });
  const { attempt } = await restoredResponse.json();
  assert.equal(attempt.status, "active");
  assert.equal(attempt.quizId, payload.quizId);
  assert.deepEqual(attempt.questions.map(({ id }) => id), payload.questions.map(({ id }) => id));
  assert.ok(Number.isInteger(attempt.elapsedSeconds));
  assert.ok(attempt.feedback[firstQuestion.id].correctAnswer);
  assert.ok(attempt.feedback[firstQuestion.id].explanation);
  const unanswered = attempt.questions.find(({ id }) => id !== firstQuestion.id);
  if (unanswered) {
    assert.equal(unanswered.correctAnswer, undefined);
    assert.equal(unanswered.explanation, undefined);
    assert.equal(attempt.feedback[unanswered.id], undefined);
  }
});

test("current attempt restores finished review from server data", async () => {
  const { cookie, payload } = await startQuiz({ category: "Number Series" });
  const finish = await request(`/api/quizzes/${payload.quizId}/finish`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ timeTaken: 23 }),
  });
  const finishedResult = await finish.json();
  assert.equal(finish.status, 200);

  const repeatedFinish = await request(`/api/quizzes/${payload.quizId}/finish`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ timeTaken: 99 }),
  });
  assert.deepEqual(await repeatedFinish.json(), finishedResult);

  const current = await request("/api/quizzes/current", {
    headers: { Cookie: cookie },
  });
  const { attempt } = await current.json();
  assert.equal(attempt.status, "finished");
  assert.equal(attempt.quizId, payload.quizId);
  assert.deepEqual(attempt.result, finishedResult);
});

test("bookmark lookup returns answer details only for requested records", async () => {
  const response = await request("/api/bookmarks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids: [2, 1, 999, 2] }),
  });
  const records = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(records.map((record) => record.id), [2, 1]);
  assert.deepEqual(Object.keys(records[0]).sort(), [
    "category",
    "correctAnswer",
    "explanation",
    "id",
    "points",
    "question",
  ]);
  assert.ok(records.every((record) => record.question));
  assert.ok(records.every((record) => record.correctAnswer));
  assert.ok(records.every((record) => record.explanation));
  assert.equal("options" in records[0], false);
  assert.equal("difficulty" in records[0], false);
});

test("bookmark lookup rejects invalid and over-limit ID lists", async () => {
  const invalidId = await request("/api/bookmarks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids: [1, "2"] }),
  });
  assert.equal(invalidId.status, 400);

  const tooManyIds = await request("/api/bookmarks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids: Array.from({ length: 101 }, (_, index) => index + 1) }),
  });
  assert.equal(tooManyIds.status, 400);
});

test("answer feedback follows a valid submission and repeat submissions fail", async () => {
  const { response: start, cookie, payload } = await startQuiz({
    category: "Number Series",
  });
  assert.equal(start.status, 201);
  assert.equal(payload.questions.length, 1);
  assert.equal("correctAnswer" in payload.questions[0], false);
  assert.equal("explanation" in payload.questions[0], false);
  assert.match(start.headers.get("set-cookie"), /HttpOnly/);

  const answer = await request(`/api/quizzes/${payload.quizId}/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ questionId: 1, selectedOption: "32" }),
  });
  const feedback = await answer.json();
  assert.equal(answer.status, 200);
  assert.equal(feedback.isCorrect, true);
  assert.equal(feedback.correctAnswer, "32");
  assert.ok(feedback.explanation);

  const repeated = await request(`/api/quizzes/${payload.quizId}/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ questionId: 1, selectedOption: "18" }),
  });
  assert.equal(repeated.status, 409);

  const finish = await request(`/api/quizzes/${payload.quizId}/finish`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ timeTaken: 19 }),
  });
  const result = await finish.json();
  assert.equal(result.stats.correct, 1);
  assert.equal(result.stats.points, 10);
  assert.equal(result.stats.percentage, 100);
  assert.equal(result.questions[0].isCorrect, true);
});

test("invalid choices and unowned sessions are rejected; finish computes review", async () => {
  const { cookie, payload } = await startQuiz({ category: "Number Series" });
  const invalidChoice = await request(`/api/quizzes/${payload.quizId}/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ questionId: 1, selectedOption: "not an option" }),
  });
  assert.equal(invalidChoice.status, 400);

  const missingSession = await request(`/api/quizzes/${payload.quizId}/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ questionId: 1, selectedOption: "32" }),
  });
  assert.equal(missingSession.status, 401);

  const invalidQuestion = await request(`/api/quizzes/${payload.quizId}/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ questionId: 999, selectedOption: "32" }),
  });
  assert.equal(invalidQuestion.status, 404);

  const finish = await request(`/api/quizzes/${payload.quizId}/finish`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ timeTaken: 7 }),
  });
  const result = await finish.json();
  assert.equal(finish.status, 200);
  assert.deepEqual(result.stats, {
    correct: 0,
    wrong: 0,
    skipped: 1,
    points: 0,
    totalPoints: 10,
    percentage: 0,
  });
  assert.equal(result.timeTaken, 7);
  assert.equal(result.questions[0].correctAnswer, "32");
  assert.equal(result.questions[0].skipped, true);

  const finishedAnswer = await request(`/api/quizzes/${payload.quizId}/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ questionId: 1, selectedOption: "32" }),
  });
  assert.equal(finishedAnswer.status, 409);
});

test("challenge catalog filters content without exposing answers and keeps legacy quiz data", async () => {
  const response = await request("/api/challenges?area=logical-thinking&q=total");
  const { challenges, total } = await response.json();
  assert.equal(response.status, 200);
  assert.equal(total, 1);
  assert.equal(challenges[0].slug, "loop-boundary");
  assert.equal("expectedAnswer" in challenges[0], false);
  assert.equal("explanation" in challenges[0], false);
  assert.ok(db.prepare("SELECT COUNT(*) AS count FROM questions").get().count > 0);
  assert.ok(db.prepare("SELECT COUNT(*) AS count FROM quiz_attempts").get());
  assert.ok(db.prepare("SELECT COUNT(*) AS count FROM schema_migrations").get().count > 0);
});

test("challenge attempts restore revealed hints and drafts, then reveal objective feedback", async () => {
  const catalog = await request("/api/challenges");
  const cookie = sessionCookie(catalog);
  const startResponse = await jsonRequest(
    "/api/challenges/loop-boundary/attempts",
    cookie,
    {},
  );
  const started = await startResponse.json();
  assert.equal(startResponse.status, 200);
  assert.equal("expectedAnswer" in started.challenge, false);
  assert.equal(started.attempt.hints.length, 0);

  const outOfOrderHint = await jsonRequest(
    `/api/challenge-attempts/${started.attempt.id}/hints/2`,
    cookie,
    {},
  );
  assert.equal(outOfOrderHint.status, 409);
  const firstHint = await jsonRequest(
    `/api/challenge-attempts/${started.attempt.id}/hints/1`,
    cookie,
    {},
  );
  assert.equal(firstHint.status, 200);

  const saveDraft = await jsonRequest(
    `/api/challenge-attempts/${started.attempt.id}`,
    cookie,
    { reasoning: "Trace i = 1, 3, 5.", solution: "9", selectedOption: "" },
    "PUT",
  );
  assert.equal(saveDraft.status, 200);
  const resumedResponse = await jsonRequest(
    "/api/challenges/loop-boundary/attempts",
    cookie,
    {},
  );
  const resumed = await resumedResponse.json();
  assert.equal(resumed.attempt.id, started.attempt.id);
  assert.equal(resumed.attempt.reasoning, "Trace i = 1, 3, 5.");
  assert.equal(resumed.attempt.hints.length, 1);

  const submit = await jsonRequest(
    `/api/challenge-attempts/${started.attempt.id}/submit`,
    cookie,
    { selectedOption: "9", reasoning: "Trace each iteration.", solution: "9" },
  );
  const submitted = await submit.json();
  assert.equal(submit.status, 200);
  assert.equal(submitted.isCorrect, true);
  assert.equal(submitted.challenge.expectedAnswer, "9");

  const reopenedResponse = await jsonRequest(
    "/api/challenges/loop-boundary/attempts",
    cookie,
    {},
  );
  const reopened = await reopenedResponse.json();
  assert.equal(reopened.attempt.status, "submitted");
  assert.equal(reopened.attempt.isCorrect, true);
  assert.equal(reopened.attempt.hints.length, 1);
  assert.ok(reopened.attempt.challenge.explanation);
});

test("open-ended challenge attempts restore rubric and persist self-assessment", async () => {
  const catalogResponse = await request("/api/challenges");
  const cookie = sessionCookie(catalogResponse);
  const catalog = await catalogResponse.json();
  const challenge = catalog.challenges.find((item) => item.evaluationMode === "guided-rubric");
  assert.ok(challenge);

  const startResponse = await jsonRequest(
    `/api/challenges/${challenge.slug}/attempts`,
    cookie,
    {},
  );
  const { attempt } = await startResponse.json();
  const submit = await jsonRequest(
    `/api/challenge-attempts/${attempt.id}/submit`,
    cookie,
    { solution: "Collect measurements and test one hypothesis at a time." },
  );
  const submitted = await submit.json();
  assert.equal(submit.status, 200);
  assert.equal(submitted.isCorrect, null);
  assert.equal(submitted.rubric.length, 9);

  const assessment = Object.fromEntries(
    submitted.rubric.map((criterion) => [criterion.id, 2]),
  );
  const saveAssessment = await jsonRequest(
    `/api/challenge-attempts/${attempt.id}/assessment`,
    cookie,
    { assessment },
    "PUT",
  );
  assert.equal(saveAssessment.status, 200);

  const restoredResponse = await request(
    `/api/challenge-attempts/${attempt.id}`,
    { headers: { Cookie: cookie } },
  );
  const restored = await restoredResponse.json();
  assert.equal(restored.attempt.rubric.length, 9);
  assert.deepEqual(restored.attempt.selfAssessment, assessment);
});

test("challenge bookmarks and dashboard progress use the session's actual activity", async () => {
  const catalog = await request("/api/challenges");
  const cookie = sessionCookie(catalog);
  const challenge = (await catalog.json()).challenges[0];
  const start = await jsonRequest(
    `/api/challenges/${challenge.slug}/attempts`,
    cookie,
    {},
  );
  assert.equal(start.status, 200);

  const bookmark = await jsonRequest(
    `/api/bookmarks/challenges/${challenge.id}`,
    cookie,
    { bookmarked: true },
    "PUT",
  );
  assert.equal(bookmark.status, 200);

  const progressResponse = await request("/api/progress", {
    headers: { Cookie: cookie },
  });

  const progress = await progressResponse.json();
  assert.equal(progress.summary.inProgress, 1);
  assert.equal(progress.summary.bookmarked, 1);
  assert.equal(progress.summary.attempts, 1);
  assert.equal(progress.recent[0].slug, challenge.slug);
  assert.equal(progress.byArea.find((item) => item.area === challenge.area).attempted, 1);
  assert.equal(progress.byDifficulty.length, 4);
  assert.ok(progress.inProgressIds.includes(challenge.id));
});

test("mock interviews enforce ownership, timed sequencing, and transparent reporting", async () => {
  const invalid = await jsonRequest("/api/interviews", null, { durationMinutes: 10 });
  assert.equal(invalid.status, 400);

  const created = await jsonRequest("/api/interviews", null, { durationMinutes: 15 });
  const cookie = sessionCookie(created);
  const interview = await created.json();
  assert.equal(created.status, 201);
  assert.equal(interview.questionCount, 3);
  assert.equal(interview.durationMinutes, 15);
  assert.ok(interview.currentQuestion);
  assert.equal("expectedAnswer" in interview.currentQuestion.challenge, false);

  const otherSession = await request("/api/interviews", {
    headers: { Cookie: "logix_challenge_session=not-the-owner" },
  });
  assert.equal(otherSession.status, 200);
  assert.deepEqual((await otherSession.json()).interviews, []);
  const denied = await request(`/api/interviews/${interview.id}`, {
    headers: { Cookie: "logix_challenge_session=not-the-owner" },
  });
  assert.equal(denied.status, 404);

  let current = interview.currentQuestion;
  let completed = 0;
  while (current) {
    const content = current.challenge;
    const submission = {
      reasoning: "I would verify the assumptions and constraints first.",
      solution: content.evaluationMode === "guided-rubric" ? "A bounded and testable solution." : "",
      selectedOption: content.options[0]?.text ?? null,
      followUpResponse: "I would measure the impact and adapt the approach.",
    };
    const submitted = await jsonRequest(
      `/api/interviews/${interview.id}/items/${current.id}/submit`,
      cookie,
      submission,
    );
    assert.equal(submitted.status, 200);
    const payload = await submitted.json();
    completed += 1;
    if (content.evaluationMode === "guided-rubric") {
      const assessment = Object.fromEntries([
        "problemUnderstanding",
        "logicalConsistency",
        "technicalCorrectness",
        "reasoningDepth",
        "alternatives",
        "practicalFeasibility",
        "explanationQuality",
        "creativity",
        "constraintAwareness",
      ].map((criterion) => [criterion, 2]));
      const assessed = await jsonRequest(
        `/api/interviews/${interview.id}/items/${current.id}/assessment`,
        cookie,
        { assessment },
        "PUT",
      );
      assert.equal(assessed.status, 200);
    }
    current = payload.currentQuestion;
  }

  const reportResponse = await request(`/api/interviews/${interview.id}`, {
    headers: { Cookie: cookie },
  });
  const report = await reportResponse.json();
  assert.equal(report.status, "completed");
  assert.equal(report.completedCount, completed);
  assert.equal(report.report.objective.scored + report.report.openEnded.submitted, 3);
  assert.match(report.report.openEnded.scoring, /self-reported/);
  assert.ok(report.report.items.some((item) => "expectedAnswer" in item.challenge));
  const progressResponse = await request("/api/progress", {
    headers: { Cookie: cookie },
  });
  const progress = await progressResponse.json();
  assert.equal(progress.summary.interviewsCompleted, 1);
  assert.equal(progress.summary.attempts, 0);
  assert.equal(progress.interviews[0].status, "completed");
});

test("mock interview expiry preserves partial work and returns an honest partial report", async () => {
  const created = await jsonRequest("/api/interviews", null, { durationMinutes: 30 });
  const cookie = sessionCookie(created);
  const interview = await created.json();
  db.prepare("UPDATE mock_interview_sessions SET deadline_at = ? WHERE id = ?")
    .run("2020-01-01T00:00:00.000Z", interview.id);

  const expiredResponse = await request(`/api/interviews/${interview.id}`, {
    headers: { Cookie: cookie },
  });
  const expired = await expiredResponse.json();
  assert.equal(expired.status, "expired");
  assert.equal(expired.completedCount, 0);
  assert.equal(expired.report.objective.scored, 0);
  assert.equal(expired.report.items.filter((item) => item.submitted).length, 0);
});

test("unreviewed challenge drafts stay private until explicitly approved and published", async () => {
  const catalogPath = fileURLToPath(new URL("../server/challenges.json", import.meta.url));
  const [seed] = readChallengeCatalog(catalogPath);
  const draft = {
    ...seed,
    id: "api-review-visibility",
    slug: "api-review-visibility",
    title: "API Review Visibility",
    problemStatement: "An API draft must remain hidden until independent review.",
  };
  importChallengeCatalog(db, [draft], { status: "draft", reviewStatus: "pending" });
  const hiddenCatalog = await request("/api/challenges?limit=100");
  assert.equal(
    (await hiddenCatalog.json()).challenges.some((challenge) => challenge.id === draft.id),
    false,
  );
  assert.equal((await request(`/api/challenges/${draft.slug}`)).status, 404);

  reviewChallengeRevision(db, draft.id, draft.version, "approved");
  publishChallengeRevision(db, draft.id, draft.version);
  const publishedCatalog = await request("/api/challenges?limit=100");
  assert.equal(
    (await publishedCatalog.json()).challenges.some((challenge) => challenge.id === draft.id),
    true,
  );
});
