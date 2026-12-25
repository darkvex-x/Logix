import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApp } from "../server/app.js";
import { createDatabase } from "../server/db.js";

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
