import { readFileSync } from "node:fs";

const areas = new Set([
  "logical-thinking",
  "creative-thinking",
  "problem-solving",
]);
const difficulties = new Set(["beginner", "intermediate", "advanced", "expert"]);
const evaluationModes = new Set(["multiple-choice", "guided-rubric"]);
const sourceClassifications = new Set([
  "original-logix",
  "research-inspired",
  "verified-report",
]);

function requireText(value, field, maxLength = 20000) {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > maxLength) {
    throw new Error(`Challenge ${field} must be a non-empty string of at most ${maxLength} characters.`);
  }
}

function validateStringList(value, field, { min = 0, max = 30, itemLength = 3000 } = {}) {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw new Error(`Challenge ${field} must contain between ${min} and ${max} items.`);
  }
  value.forEach((item, index) => requireText(item, `${field}[${index}]`, itemLength));
}

export function validateChallengeCatalog(challenges) {
  if (!Array.isArray(challenges) || challenges.length === 0) {
    throw new Error("Challenge catalog must be a non-empty array.");
  }

  const ids = new Set();
  const slugs = new Set();
  const statements = new Set();

  for (const challenge of challenges) {
    if (!challenge || typeof challenge !== "object" || Array.isArray(challenge)) {
      throw new Error("Each challenge must be an object.");
    }
    for (const field of [
      "id",
      "slug",
      "title",
      "subcategory",
      "challengeType",
      "technicalDomain",
      "description",
      "problemStatement",
      "explanation",
      "timeComplexity",
      "spaceComplexity",
      "sourceClassification",
      "interviewFollowup",
      "interviewConstraint",
    ]) {
      requireText(challenge[field], field);
    }
    if (
      typeof challenge.inputOutputSpec !== "string" ||
      challenge.inputOutputSpec.length > 20000
    ) {
      throw new Error(`Challenge ${challenge.id} inputOutputSpec must be text of at most 20000 characters.`);
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(challenge.id) ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(challenge.slug)) {
      throw new Error("Challenge IDs and slugs must be lowercase kebab-case.");
    }
    if (!areas.has(challenge.area)) throw new Error(`Unsupported challenge area: ${challenge.area}.`);
    if (!difficulties.has(challenge.difficulty)) {
      throw new Error(`Unsupported challenge difficulty: ${challenge.difficulty}.`);
    }
    if (!evaluationModes.has(challenge.evaluationMode)) {
      throw new Error(`Unsupported challenge evaluation mode: ${challenge.evaluationMode}.`);
    }
    if (!sourceClassifications.has(challenge.sourceClassification)) {
      throw new Error(`Unsupported source classification: ${challenge.sourceClassification}.`);
    }
    if (!Number.isSafeInteger(challenge.version) || challenge.version < 1) {
      throw new Error(`Challenge ${challenge.id} must have a positive integer version.`);
    }
    validateStringList(challenge.constraints, "constraints", { max: 20 });
    validateStringList(challenge.reasoningSteps, "reasoningSteps", { min: 1 });
    validateStringList(challenge.hints, "hints", { min: 1, max: 10 });
    validateStringList(challenge.commonMistakes, "commonMistakes");
    validateStringList(challenge.learningObjectives, "learningObjectives", { min: 1 });
    if (!Array.isArray(challenge.alternatives) || challenge.alternatives.length > 20) {
      throw new Error(`Challenge ${challenge.id} alternatives must be an array of at most 20 items.`);
    }
    challenge.alternatives.forEach((alternative) => {
      requireText(alternative?.title, "alternative title", 200);
      requireText(alternative?.description, "alternative description", 3000);
      requireText(alternative?.tradeoffs, "alternative trade-offs", 3000);
    });

    if (challenge.evaluationMode === "multiple-choice") {
      validateStringList(challenge.options, "options", { min: 2, max: 8, itemLength: 1000 });
      if (new Set(challenge.options).size !== challenge.options.length) {
        throw new Error(`Challenge ${challenge.id} options must be unique.`);
      }
      if (!challenge.options.includes(challenge.expectedAnswer)) {
        throw new Error(`Challenge ${challenge.id} expectedAnswer must match one of its options.`);
      }
    } else if (
      challenge.expectedAnswer !== null ||
      !Array.isArray(challenge.options) ||
      challenge.options.length !== 0
    ) {
      throw new Error(`Guided-rubric challenge ${challenge.id} must not have an expected answer or options.`);
    }

    if (
      challenge.sourceClassification === "verified-report" &&
      (!challenge.companyAttribution || !challenge.sourceUrl)
    ) {
      throw new Error(`Verified report ${challenge.id} requires company attribution and a source URL.`);
    }
    if (
      challenge.sourceClassification === "research-inspired" &&
      !challenge.sourceUrl
    ) {
      throw new Error(`Research-inspired challenge ${challenge.id} requires a source URL.`);
    }
    if (challenge.sourceUrl !== null) {
      let source;
      try {
        source = new URL(challenge.sourceUrl);
      } catch {
        throw new Error(`Challenge ${challenge.id} sourceUrl must be a valid HTTPS URL.`);
      }
      if (source.protocol !== "https:") {
        throw new Error(`Challenge ${challenge.id} sourceUrl must use HTTPS.`);
      }
    }
    if (
      challenge.companyAttribution !== null &&
      challenge.sourceClassification !== "verified-report"
    ) {
      throw new Error(`Company attribution is only allowed for verified reports (${challenge.id}).`);
    }

    const normalizedStatement = challenge.problemStatement.replace(/\s+/g, " ").trim().toLowerCase();
    if (ids.has(challenge.id)) throw new Error(`Duplicate challenge ID: ${challenge.id}.`);
    if (slugs.has(challenge.slug)) throw new Error(`Duplicate challenge slug: ${challenge.slug}.`);
    if (statements.has(normalizedStatement)) {
      throw new Error(`Duplicate challenge statement detected for ${challenge.id}.`);
    }
    ids.add(challenge.id);
    slugs.add(challenge.slug);
    statements.add(normalizedStatement);
  }

  return challenges;
}

export function readChallengeCatalog(path) {
  const parsed = JSON.parse(readFileSync(path, "utf8"));
  return validateChallengeCatalog(parsed);
}

export function importChallengeCatalog(
  db,
  challenges,
  { status = "published", reviewStatus = "approved" } = {},
) {
  validateChallengeCatalog(challenges);
  if (!["draft", "published"].includes(status)) {
    throw new Error("Imported challenge status must be draft or published.");
  }
  if (!["pending", "approved"].includes(reviewStatus)) {
    throw new Error("Imported challenge review status must be pending or approved.");
  }
  if (status === "published" && reviewStatus !== "approved") {
    throw new Error("Published challenges must be approved.");
  }
  const insertChallenge = db.prepare(`
    INSERT INTO challenges (
      id, slug, title, area, subcategory, difficulty, challenge_type,
      technical_domain, description, problem_statement, constraints_json,
      input_output_spec, evaluation_mode, expected_answer, explanation,
      reasoning_steps_json, time_complexity, space_complexity,
      source_classification, company_attribution, source_url, content_version,
      review_status, interview_follow_up, interview_constraint, status
    ) VALUES (
      @id, @slug, @title, @area, @subcategory, @difficulty, @challengeType,
      @technicalDomain, @description, @problemStatement, @constraintsJson,
      @inputOutputSpec, @evaluationMode, @expectedAnswer, @explanation,
      @reasoningStepsJson, @timeComplexity, @spaceComplexity,
      @sourceClassification, @companyAttribution, @sourceUrl, @version,
      @reviewStatus, @interviewFollowup, @interviewConstraint, @status
    )
  `);
  const insertRevision = db.prepare(`
    INSERT INTO challenge_content_revisions
      (challenge_id, content_version, content_json, review_status)
    VALUES (?, ?, ?, ?)
  `);
  const insertHint = db.prepare(
    "INSERT INTO challenge_hints (challenge_id, hint_order, hint) VALUES (?, ?, ?)",
  );
  const insertOption = db.prepare(
    "INSERT INTO challenge_options (challenge_id, option_order, option_text, is_correct) VALUES (?, ?, ?, ?)",
  );
  const insertAlternative = db.prepare(`
    INSERT INTO challenge_alternatives
      (challenge_id, alternative_order, title, description, tradeoffs)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertMistake = db.prepare(
    "INSERT INTO challenge_mistakes (challenge_id, mistake_order, description) VALUES (?, ?, ?)",
  );
  const insertObjective = db.prepare(
    "INSERT INTO challenge_objectives (challenge_id, objective_order, objective) VALUES (?, ?, ?)",
  );

  const importAll = db.transaction((items) => {
    for (const challenge of items) {
      if (
        db.prepare("SELECT 1 FROM challenges WHERE id = ? OR slug = ?").get(challenge.id, challenge.slug)
      ) {
        throw new Error(`Challenge ID or slug already exists: ${challenge.id} (${challenge.slug}).`);
      }
      insertChallenge.run({
        ...challenge,
        constraintsJson: JSON.stringify(challenge.constraints),
        reasoningStepsJson: JSON.stringify(challenge.reasoningSteps),
        reviewStatus,
        status,
      });
      insertRevision.run(
        challenge.id,
        challenge.version,
        JSON.stringify(challenge),
        reviewStatus,
      );
      challenge.hints.forEach((hint, index) => insertHint.run(challenge.id, index + 1, hint));
      challenge.options.forEach((option, index) =>
        insertOption.run(challenge.id, index + 1, option, Number(option === challenge.expectedAnswer)),
      );
      challenge.alternatives.forEach((alternative, index) =>
        insertAlternative.run(
          challenge.id,
          index + 1,
          alternative.title,
          alternative.description,
          alternative.tradeoffs,
        ),
      );
      challenge.commonMistakes.forEach((mistake, index) =>
        insertMistake.run(challenge.id, index + 1, mistake),
      );
      challenge.learningObjectives.forEach((objective, index) =>
        insertObjective.run(challenge.id, index + 1, objective),
      );
    }
  });
  importAll(challenges);
  return challenges.length;
}

export function getChallengeContent(db, challengeId) {
  const challenge = db.prepare("SELECT * FROM challenges WHERE id = ?").get(challengeId);
  if (!challenge) return null;
  return {
    id: challenge.id,
    slug: challenge.slug,
    title: challenge.title,
    area: challenge.area,
    subcategory: challenge.subcategory,
    difficulty: challenge.difficulty,
    challengeType: challenge.challenge_type,
    technicalDomain: challenge.technical_domain,
    description: challenge.description,
    problemStatement: challenge.problem_statement,
    constraints: JSON.parse(challenge.constraints_json),
    inputOutputSpec: challenge.input_output_spec,
    evaluationMode: challenge.evaluation_mode,
    expectedAnswer: challenge.expected_answer,
    options: db.prepare(`
      SELECT option_text FROM challenge_options
      WHERE challenge_id = ? ORDER BY option_order
    `).all(challengeId).map(({ option_text }) => option_text),
    explanation: challenge.explanation,
    reasoningSteps: JSON.parse(challenge.reasoning_steps_json),
    alternatives: db.prepare(`
      SELECT title, description, tradeoffs FROM challenge_alternatives
      WHERE challenge_id = ? ORDER BY alternative_order
    `).all(challengeId),
    commonMistakes: db.prepare(`
      SELECT description FROM challenge_mistakes
      WHERE challenge_id = ? ORDER BY mistake_order
    `).all(challengeId).map(({ description }) => description),
    timeComplexity: challenge.time_complexity,
    spaceComplexity: challenge.space_complexity,
    learningObjectives: db.prepare(`
      SELECT objective FROM challenge_objectives
      WHERE challenge_id = ? ORDER BY objective_order
    `).all(challengeId).map(({ objective }) => objective),
    sourceClassification: challenge.source_classification,
    companyAttribution: challenge.company_attribution,
    sourceUrl: challenge.source_url,
    version: challenge.content_version,
    interviewFollowup: challenge.interview_follow_up,
    interviewConstraint: challenge.interview_constraint,
    hints: db.prepare(`
      SELECT hint FROM challenge_hints
      WHERE challenge_id = ? ORDER BY hint_order
    `).all(challengeId).map(({ hint }) => hint),
  };
}

export function stageChallengeRevision(db, challenge) {
  validateChallengeCatalog([challenge]);
  const current = db.prepare(`
    SELECT id, slug, content_version FROM challenges
    WHERE id = ? OR slug = ?
  `).get(challenge.id, challenge.slug);
  if (!current || current.id !== challenge.id || current.slug !== challenge.slug) {
    throw new Error(`Cannot revise unknown or mismatched challenge ${challenge.id}.`);
  }
  if (challenge.version !== current.content_version + 1) {
    throw new Error(
      `Revision ${challenge.id} must be version ${current.content_version + 1}.`,
    );
  }
  const existing = db.prepare(`
    SELECT review_status FROM challenge_content_revisions
    WHERE challenge_id = ? AND content_version = ?
  `).get(challenge.id, challenge.version);
  if (existing && existing.review_status !== "needs_revision") {
    throw new Error(`Revision ${challenge.id} v${challenge.version} already exists.`);
  }
  if (existing) {
    db.prepare(`
      UPDATE challenge_content_revisions
      SET content_json = ?, review_status = 'pending', review_note = '',
          created_at = CURRENT_TIMESTAMP, reviewed_at = NULL
      WHERE challenge_id = ? AND content_version = ?
    `).run(JSON.stringify(challenge), challenge.id, challenge.version);
    return;
  }
  db.prepare(`
    INSERT INTO challenge_content_revisions
      (challenge_id, content_version, content_json, review_status)
    VALUES (?, ?, ?, 'pending')
  `).run(challenge.id, challenge.version, JSON.stringify(challenge));
}

export function reviewChallengeRevision(db, challengeId, version, decision, note = "") {
  if (!["approved", "needs_revision"].includes(decision)) {
    throw new Error("Review decision must be approved or needs_revision.");
  }
  if (typeof note !== "string" || note.length > 2000) {
    throw new Error("Review note must be text no longer than 2000 characters.");
  }
  const result = db.prepare(`
    UPDATE challenge_content_revisions
    SET review_status = ?, review_note = ?, reviewed_at = CURRENT_TIMESTAMP
    WHERE challenge_id = ? AND content_version = ? AND review_status IN ('pending', 'needs_revision')
  `).run(decision, note.trim(), challengeId, version);
  if (result.changes !== 1) {
    throw new Error(`Pending revision ${challengeId} v${version} was not found.`);
  }
  return decision;
}

export function publishChallengeRevision(db, challengeId, version) {
  const publish = db.transaction(() => {
    const revision = db.prepare(`
      SELECT content_json, review_status FROM challenge_content_revisions
      WHERE challenge_id = ? AND content_version = ?
    `).get(challengeId, version);
    if (!revision) throw new Error(`Revision ${challengeId} v${version} was not found.`);
    if (revision.review_status !== "approved") {
      throw new Error(`Revision ${challengeId} v${version} must be approved before publishing.`);
    }
    const content = JSON.parse(revision.content_json);
    validateChallengeCatalog([content]);
    const current = db.prepare("SELECT * FROM challenges WHERE id = ?").get(challengeId);
    if (!current) throw new Error(`Challenge ${challengeId} was not found.`);
    if (version === current.content_version) {
      if (current.status !== "draft") {
        throw new Error(`Challenge ${challengeId} is already published at v${version}.`);
      }
      db.prepare(`
        UPDATE challenges SET status = 'published', review_status = 'approved',
          updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).run(challengeId);
      return;
    }
    if (current.status !== "published" || version !== current.content_version + 1) {
      throw new Error(`Revision ${challengeId} v${version} is not the next publishable version.`);
    }

    const currentContent = getChallengeContent(db, challengeId);
    db.prepare(`
      INSERT OR IGNORE INTO challenge_content_revisions
        (challenge_id, content_version, content_json, review_status, reviewed_at)
      VALUES (?, ?, ?, 'approved', CURRENT_TIMESTAMP)
    `).run(challengeId, current.content_version, JSON.stringify(currentContent));
    db.prepare(`
      UPDATE challenges SET
        title = @title, area = @area, subcategory = @subcategory,
        difficulty = @difficulty, challenge_type = @challengeType,
        technical_domain = @technicalDomain, description = @description,
        problem_statement = @problemStatement, constraints_json = @constraintsJson,
        input_output_spec = @inputOutputSpec, evaluation_mode = @evaluationMode,
        expected_answer = @expectedAnswer, explanation = @explanation,
        reasoning_steps_json = @reasoningStepsJson, time_complexity = @timeComplexity,
        space_complexity = @spaceComplexity, source_classification = @sourceClassification,
        company_attribution = @companyAttribution, source_url = @sourceUrl,
        content_version = @version, interview_follow_up = @interviewFollowup,
        interview_constraint = @interviewConstraint, review_status = 'approved',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `).run({
      ...content,
      constraintsJson: JSON.stringify(content.constraints),
      reasoningStepsJson: JSON.stringify(content.reasoningSteps),
    });
    for (const table of [
      "challenge_hints",
      "challenge_options",
      "challenge_alternatives",
      "challenge_mistakes",
      "challenge_objectives",
    ]) {
      db.prepare(`DELETE FROM ${table} WHERE challenge_id = ?`).run(challengeId);
    }
    content.hints.forEach((hint, index) =>
      db.prepare("INSERT INTO challenge_hints (challenge_id, hint_order, hint) VALUES (?, ?, ?)")
        .run(challengeId, index + 1, hint),
    );
    content.options.forEach((option, index) =>
      db.prepare(`
        INSERT INTO challenge_options (challenge_id, option_order, option_text, is_correct)
        VALUES (?, ?, ?, ?)
      `).run(challengeId, index + 1, option, Number(option === content.expectedAnswer)),
    );
    content.alternatives.forEach((alternative, index) =>
      db.prepare(`
        INSERT INTO challenge_alternatives
          (challenge_id, alternative_order, title, description, tradeoffs)
        VALUES (?, ?, ?, ?, ?)
      `).run(challengeId, index + 1, alternative.title, alternative.description, alternative.tradeoffs),
    );
    content.commonMistakes.forEach((description, index) =>
      db.prepare(`
        INSERT INTO challenge_mistakes (challenge_id, mistake_order, description)
        VALUES (?, ?, ?)
      `).run(challengeId, index + 1, description),
    );
    content.learningObjectives.forEach((objective, index) =>
      db.prepare(`
        INSERT INTO challenge_objectives (challenge_id, objective_order, objective)
        VALUES (?, ?, ?)
      `).run(challengeId, index + 1, objective),
    );
  });
  publish();
}
