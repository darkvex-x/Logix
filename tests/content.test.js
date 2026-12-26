import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createApp } from "../server/app.js";
import {
  getChallengeContent,
  importChallengeCatalog,
  publishChallengeRevision,
  readChallengeCatalog,
  reviewChallengeRevision,
  stageChallengeRevision,
} from "../server/challenge-content.js";
import { createDatabase } from "../server/db.js";

const catalogPath = fileURLToPath(new URL("../server/challenges.json", import.meta.url));

test("content revisions require approval and preserve the prior published version", () => {
  const db = createDatabase(":memory:");
  try {
    const [seed] = readChallengeCatalog(catalogPath);
    const original = getChallengeContent(db, seed.id);
    const revision = { ...original, version: original.version + 1, title: `${original.title} Revised` };
    stageChallengeRevision(db, revision);

    assert.throws(
      () => publishChallengeRevision(db, original.id, revision.version),
      /must be approved/,
    );
    assert.equal(db.prepare("SELECT title FROM challenges WHERE id = ?").get(original.id).title, original.title);

    reviewChallengeRevision(db, original.id, revision.version, "approved", "Verified updated prompt.");
    publishChallengeRevision(db, original.id, revision.version);

    const current = db.prepare("SELECT title, content_version FROM challenges WHERE id = ?").get(original.id);
    assert.equal(current.title, revision.title);
    assert.equal(current.content_version, revision.version);
    const previous = db.prepare(`
      SELECT content_json FROM challenge_content_revisions
      WHERE challenge_id = ? AND content_version = ?
    `).get(original.id, original.version);
    assert.equal(JSON.parse(previous.content_json).title, original.title);
  } finally {
    db.close();
  }
});

test("new challenge imports remain unpublished until reviewed and explicitly published", () => {
  const db = createDatabase(":memory:");
  try {
    const [seed] = readChallengeCatalog(catalogPath);
    const challenge = {
      ...seed,
      id: "review-workflow-test",
      slug: "review-workflow-test",
      title: "Review Workflow Test",
      problemStatement: "A unique content workflow test statement.",
      version: 1,
    };
    importChallengeCatalog(db, [challenge], { status: "draft", reviewStatus: "pending" });

    let row = db.prepare(`
      SELECT status, review_status FROM challenges WHERE id = ?
    `).get(challenge.id);
    assert.deepEqual(row, { status: "draft", review_status: "pending" });
    assert.throws(
      () => publishChallengeRevision(db, challenge.id, 1),
      /must be approved/,
    );

    reviewChallengeRevision(db, challenge.id, 1, "approved");
    publishChallengeRevision(db, challenge.id, 1);
    row = db.prepare(`
      SELECT status, review_status FROM challenges WHERE id = ?
    `).get(challenge.id);
    assert.deepEqual(row, { status: "published", review_status: "approved" });
  } finally {
    db.close();
  }
});

test("active attempts continue using their original challenge content after publication", async () => {
  const db = createDatabase(":memory:");
  const server = createApp(db).listen(0);
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const row = db.prepare(`
      SELECT id, slug, expected_answer FROM challenges
      WHERE area = 'logical-thinking' AND evaluation_mode = 'multiple-choice'
      ORDER BY title LIMIT 1
    `).get();
    const startResponse = await fetch(`${baseUrl}/api/challenges/${row.slug}/attempts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const cookie = startResponse.headers.get("set-cookie").split(";")[0];
    const started = await startResponse.json();
    const originalTitle = started.challenge.title;
    const originalVersion = started.challenge.version;

    const revision = {
      ...getChallengeContent(db, row.id),
      version: originalVersion + 1,
      title: `${originalTitle} Updated`,
    };
    stageChallengeRevision(db, revision);
    reviewChallengeRevision(db, row.id, revision.version, "approved");
    publishChallengeRevision(db, row.id, revision.version);

    const restoredResponse = await fetch(
      `${baseUrl}/api/challenge-attempts/${started.attempt.id}`,
      { headers: { Cookie: cookie } },
    );
    const restored = await restoredResponse.json();
    assert.equal(restored.challenge.title, originalTitle);
    assert.equal(restored.challenge.version, originalVersion);

    const currentResponse = await fetch(`${baseUrl}/api/challenges/${row.slug}`);
    const current = await currentResponse.json();
    assert.equal(current.challenge.title, revision.title);
    assert.equal(current.challenge.version, revision.version);

    const submittedResponse = await fetch(
      `${baseUrl}/api/challenge-attempts/${started.attempt.id}/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
        },
        body: JSON.stringify({ selectedOption: row.expected_answer }),
      },
    );
    const submitted = await submittedResponse.json();
    assert.equal(submitted.isCorrect, true);
    assert.equal(submitted.challenge.title, originalTitle);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    db.close();
  }
});
