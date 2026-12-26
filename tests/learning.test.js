import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { buildProgress, buildRecommendations } from "../server/learning.js";
import { createDatabase } from "../server/db.js";

function addObjectiveAttempt(db, challenge, sessionHash, correct) {
  const id = randomUUID();
  db.prepare(`
    INSERT INTO challenge_attempts
      (id, challenge_id, session_hash, content_version, status, selected_option,
       started_at, updated_at, submitted_at)
    VALUES (?, ?, ?, ?, 'submitted', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  `).run(
    id,
    challenge.id,
    sessionHash,
    challenge.content_version,
    correct ? challenge.expected_answer : db.prepare(`
      SELECT option_text FROM challenge_options
      WHERE challenge_id = ? AND is_correct = 0 ORDER BY option_order LIMIT 1
    `).get(challenge.id).option_text,
  );
}

test("adaptive recommendations require multiple results and never repeat a completed challenge", () => {
  const db = createDatabase(":memory:");
  try {
    const sessionHash = "learning-session";
    const beginner = db.prepare(`
      SELECT * FROM challenges
      WHERE area = 'logical-thinking' AND difficulty = 'beginner'
        AND evaluation_mode = 'multiple-choice'
      ORDER BY title LIMIT 1
    `).get();
    const oneResult = () => buildRecommendations(db, sessionHash)
      .learningPath.find((item) => item.area === "logical-thinking");

    addObjectiveAttempt(db, beginner, sessionHash, true);
    assert.equal(oneResult().difficulty, "beginner");
    assert.match(oneResult().reason, /one result is not enough/);

    addObjectiveAttempt(db, beginner, sessionHash, true);
    const recommendation = oneResult();
    assert.equal(recommendation.difficulty, "intermediate");
    assert.notEqual(recommendation.challengeId, beginner.id);

    const progress = buildProgress(db, sessionHash);
    assert.equal(progress.objective.accuracy, 100);
    assert.equal(progress.objective.scored, 2);
    assert.equal(progress.summary.completed, 1);
    assert.equal(buildProgress(db, "another-session").summary.attempts, 0);
  } finally {
    db.close();
  }
});

test("low objective results produce an explainable reinforcement recommendation", () => {
  const db = createDatabase(":memory:");
  try {
    const sessionHash = "reinforcement-session";
    const beginner = db.prepare(`
      SELECT * FROM challenges
      WHERE area = 'logical-thinking' AND difficulty = 'beginner'
        AND evaluation_mode = 'multiple-choice'
      ORDER BY title LIMIT 1
    `).get();
    addObjectiveAttempt(db, beginner, sessionHash, false);
    addObjectiveAttempt(db, beginner, sessionHash, false);

    const recommendations = buildRecommendations(db, sessionHash);
    const learningPath = recommendations.learningPath.find((item) =>
      item.area === "logical-thinking");
    assert.equal(learningPath.difficulty, "beginner");
    assert.match(learningPath.reason, /practicing logical thinking/);
    assert.deepEqual(
      recommendations.weakAreas.map((area) => area.area),
      ["logical-thinking"],
    );
    assert.equal(recommendations.weakAreas[0].objectiveAccuracy, 0);
    assert.equal(recommendations.weakAreas[0].evidence, "objective answers");
  } finally {
    db.close();
  }
});
