import { createHash, randomBytes, randomUUID } from "node:crypto";
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildProgress, buildRecommendations } from "./learning.js";
import { getChallengeContent } from "./challenge-content.js";

const COOKIE_NAME = "logix_quiz_session";
const CHALLENGE_COOKIE_NAME = "logix_challenge_session";
const MAX_BOOKMARK_IDS = 100;
const RUBRIC_CRITERIA = [
  "problemUnderstanding",
  "logicalConsistency",
  "technicalCorrectness",
  "reasoningDepth",
  "alternatives",
  "practicalFeasibility",
  "explanationQuality",
  "creativity",
  "constraintAwareness",
];
const RUBRIC_LABELS = {
  problemUnderstanding: "Problem understanding",
  logicalConsistency: "Logical consistency",
  technicalCorrectness: "Technical correctness",
  reasoningDepth: "Reasoning depth",
  alternatives: "Alternative approaches",
  practicalFeasibility: "Practical feasibility",
  explanationQuality: "Explanation quality",
  creativity: "Creativity",
  constraintAwareness: "Awareness of constraints",
};
const RUBRIC_LEVELS = [
  "Not addressed yet",
  "Partly considered",
  "Reasoned through",
  "Clearly justified",
];

function publicQuestion(row) {
  return {
    id: row.id,
    question: row.question,
    options: JSON.parse(row.options_json),
    difficulty: row.difficulty,
    category: row.category,
    points: row.points,
  };
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function readCookie(request) {
  const value = request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
  return value ? decodeURIComponent(value) : null;
}

function readNamedCookie(request, name) {
  return request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1) || null;
}

function textField(value, field, maxLength = 12000) {
  if (typeof value !== "string" || value.length > maxLength) {
    throw new Error(`${field} must be text no longer than ${maxLength} characters.`);
  }
  return value.trim();
}

function jsonArray(value) {
  return JSON.parse(value || "[]");
}

function errorResponse(response, status, error) {
  return response.status(status).json({ error });
}

export function createApp(db, { serveClient = false } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "16kb" }));
  const getQuestions = db.prepare("SELECT * FROM questions ORDER BY id");
  const getQuestion = db.prepare("SELECT * FROM questions WHERE id = ?");
  const getAttempt = db.prepare(
    "SELECT * FROM quiz_attempts WHERE id = ? AND token_hash = ?",
  );
  const attemptQuestions = db.prepare(`
    SELECT q.* FROM quiz_questions qq
    JOIN questions q ON q.id = qq.question_id
    WHERE qq.quiz_id = ? ORDER BY qq.position
  `);
  const getCurrentAttempt = db.prepare(`
    SELECT * FROM quiz_attempts
    WHERE token_hash = ?
    ORDER BY started_at DESC, rowid DESC
    LIMIT 1
  `);
  const getChallengeRow = db.prepare(
    "SELECT * FROM challenges WHERE slug = ? AND status = 'published' AND review_status = 'approved'",
  );
  const getChallengeById = db.prepare(
    "SELECT * FROM challenges WHERE id = ? AND status = 'published' AND review_status = 'approved'",
  );
  const getChallengeHints = db.prepare(
    "SELECT hint_order, hint FROM challenge_hints WHERE challenge_id = ? ORDER BY hint_order",
  );
  const getChallengeOptions = db.prepare(
    "SELECT option_order, option_text FROM challenge_options WHERE challenge_id = ? ORDER BY option_order",
  );
  const getChallengeAlternatives = db.prepare(`
    SELECT title, description, tradeoffs FROM challenge_alternatives
    WHERE challenge_id = ? ORDER BY alternative_order
  `);
  const getChallengeMistakes = db.prepare(`
    SELECT description FROM challenge_mistakes
    WHERE challenge_id = ? ORDER BY mistake_order
  `);
  const getChallengeObjectives = db.prepare(`
    SELECT objective FROM challenge_objectives
    WHERE challenge_id = ? ORDER BY objective_order
  `);

  function publicChallenge(row, { reveal = false, includeHints = false } = {}) {
    const challenge = {
      id: row.id,
      slug: row.slug,
      title: row.title,
      area: row.area,
      subcategory: row.subcategory,
      difficulty: row.difficulty,
      challengeType: row.challenge_type,
      technicalDomain: row.technical_domain,
      description: row.description,
      problemStatement: row.problem_statement,
      constraints: jsonArray(row.constraints_json),
      inputOutputSpec: row.input_output_spec,
      evaluationMode: row.evaluation_mode,
      options: getChallengeOptions.all(row.id).map(({ option_order, option_text }) => ({
        id: option_order,
        text: option_text,
      })),
      hintCount: getChallengeHints.all(row.id).length,
      learningObjectives: getChallengeObjectives.all(row.id).map(({ objective }) => objective),
      source: {
        classification: row.source_classification,
        company: row.company_attribution,
        url: row.source_url,
      },
      version: row.content_version,
    };
    if (includeHints) {
      challenge.hints = getChallengeHints.all(row.id);
    }
    if (reveal) {
      challenge.expectedAnswer = row.expected_answer;
      challenge.explanation = row.explanation;
      challenge.reasoningSteps = jsonArray(row.reasoning_steps_json);
      challenge.alternatives = getChallengeAlternatives.all(row.id);
      challenge.commonMistakes = getChallengeMistakes.all(row.id).map(({ description }) => description);
      challenge.timeComplexity = row.time_complexity;
      challenge.spaceComplexity = row.space_complexity;
    }
    return challenge;
  }

  function getChallengeVersionContent(challengeId, version) {
    const revision = db.prepare(`
      SELECT content_json FROM challenge_content_revisions
      WHERE challenge_id = ? AND content_version = ?
    `).get(challengeId, version);
    if (revision) return JSON.parse(revision.content_json);
    const current = getChallengeContent(db, challengeId);
    if (current?.version === version) return current;
    throw new Error(`Challenge content version ${challengeId} v${version} is unavailable.`);
  }

  function publicChallengeContent(content, { reveal = false, includeHints = false } = {}) {
    const challenge = {
      id: content.id,
      slug: content.slug,
      title: content.title,
      area: content.area,
      subcategory: content.subcategory,
      difficulty: content.difficulty,
      challengeType: content.challengeType,
      technicalDomain: content.technicalDomain,
      description: content.description,
      problemStatement: content.problemStatement,
      constraints: content.constraints,
      inputOutputSpec: content.inputOutputSpec,
      evaluationMode: content.evaluationMode,
      options: content.options.map((text, index) => ({ id: index + 1, text })),
      hintCount: content.hints.length,
      learningObjectives: content.learningObjectives,
      source: {
        classification: content.sourceClassification,
        company: content.companyAttribution,
        url: content.sourceUrl,
      },
      version: content.version,
    };
    if (includeHints) {
      challenge.hints = content.hints.map((hint, index) => ({
        hint_order: index + 1,
        hint,
      }));
    }
    if (reveal) {
      challenge.expectedAnswer = content.expectedAnswer;
      challenge.explanation = content.explanation;
      challenge.reasoningSteps = content.reasoningSteps;
      challenge.alternatives = content.alternatives;
      challenge.commonMistakes = content.commonMistakes;
      challenge.timeComplexity = content.timeComplexity;
      challenge.spaceComplexity = content.spaceComplexity;
    }
    return challenge;
  }

  function getOwnedChallengeAttempt(request, response) {
    const token = readNamedCookie(request, CHALLENGE_COOKIE_NAME);
    if (!token) {
      errorResponse(response, 401, "Challenge session is missing or invalid.");
      return null;
    }
    const attempt = db.prepare(`
      SELECT * FROM challenge_attempts WHERE id = ? AND session_hash = ?
    `).get(request.params.attemptId, hashToken(token));
    if (!attempt) {
      errorResponse(response, 404, "Challenge attempt was not found.");
      return null;
    }
    return attempt;
  }

  function getChallengeAttemptResponse(attempt) {
    const content = getChallengeVersionContent(attempt.challenge_id, attempt.content_version);
    const result = {
      id: attempt.id,
      challengeId: attempt.challenge_id,
      status: attempt.status,
      reasoning: attempt.draft_reasoning,
      solution: attempt.draft_solution,
      alternatives: attempt.draft_alternatives,
      selectedOption: attempt.selected_option,
      hintsRevealed: attempt.hints_revealed,
      selfAssessment: attempt.self_assessment_json
        ? JSON.parse(attempt.self_assessment_json)
        : null,
      hints: content.hints.slice(0, attempt.hints_revealed).map((hint, index) => ({
        hint_order: index + 1,
        hint,
      })),
      startedAt: attempt.started_at,
      updatedAt: attempt.updated_at,
    };
    if (attempt.status === "submitted") {
      result.isCorrect = content.evaluationMode === "multiple-choice"
        ? attempt.selected_option === content.expectedAnswer
        : null;
      result.challenge = publicChallengeContent(content, { reveal: true });
      if (content.evaluationMode === "guided-rubric") {
        result.rubric = RUBRIC_CRITERIA.map((id) => ({
          id,
          label: RUBRIC_LABELS[id],
          levels: RUBRIC_LEVELS,
        }));
      }
    }
    return result;
  }

  function getInterviewSession(sessionId, sessionHash) {
    const interview = db.prepare(`
      SELECT * FROM mock_interview_sessions WHERE id = ? AND session_hash = ?
    `).get(sessionId, sessionHash);
    if (!interview) return null;
    if (
      interview.status === "active" &&
      Date.now() >= new Date(interview.deadline_at).getTime()
    ) {
      db.prepare(`
        UPDATE mock_interview_sessions SET status = 'expired'
        WHERE id = ? AND status = 'active'
      `).run(interview.id);
      interview.status = "expired";
    }
    return interview;
  }

  function getInterviewResponse(interview) {
    const items = db.prepare(`
      SELECT * FROM mock_interview_items
      WHERE session_id = ? ORDER BY position
    `).all(interview.id);
    const reportReady = interview.status !== "active";
    const completedItems = items.filter((item) => item.submitted_at);
    const currentItem = reportReady
      ? null
      : items.find((item) => !item.submitted_at) || null;
    const objectiveItems = completedItems.filter((item) =>
      getChallengeVersionContent(item.challenge_id, item.content_version).evaluationMode === "multiple-choice");
    const selfRatings = completedItems.flatMap((item) => {
      if (!item.self_assessment_json) return [];
      const assessment = JSON.parse(item.self_assessment_json);
      return Object.values(assessment).filter(Number.isFinite);
    });
    const response = {
      id: interview.id,
      status: interview.status,
      durationMinutes: interview.duration_seconds / 60,
      startedAt: interview.started_at,
      deadlineAt: interview.deadline_at,
      completedAt: interview.completed_at,
      timeRemainingSeconds: interview.status === "active"
        ? Math.max(0, Math.ceil((new Date(interview.deadline_at).getTime() - Date.now()) / 1000))
        : 0,
      questionCount: items.length,
      completedCount: completedItems.length,
    };
    if (!reportReady) {
      response.completedItems = completedItems.map((item) => ({
        id: item.id,
        position: item.position,
        submittedAt: item.submitted_at,
      }));
      response.currentQuestion = currentItem
        ? {
            id: currentItem.id,
            position: currentItem.position,
            challenge: publicChallengeContent(getChallengeVersionContent(
              currentItem.challenge_id,
              currentItem.content_version,
            )),
            followUpQuestion: currentItem.follow_up_question,
            unexpectedConstraint: currentItem.unexpected_constraint,
            reasoning: currentItem.reasoning,
            solution: currentItem.solution,
            alternatives: currentItem.alternatives,
            selectedOption: currentItem.selected_option,
            followUpResponse: currentItem.follow_up_response,
          }
        : null;
      return response;
    }
    response.report = {
      objective: {
        correct: objectiveItems.filter((item) => item.is_correct === 1).length,
        scored: objectiveItems.length,
        accuracy: objectiveItems.length
          ? Math.round(
              (objectiveItems.filter((item) => item.is_correct === 1).length /
                objectiveItems.length) * 100,
            )
          : null,
      },
      openEnded: {
        submitted: completedItems.length - objectiveItems.length,
        ratedResponses: completedItems.filter((item) => item.self_assessment_json).length,
        averageSelfRating: selfRatings.length
          ? Math.round((selfRatings.reduce((sum, value) => sum + value, 0) / selfRatings.length) * 100) / 100
          : null,
        maximumRating: 3,
        scoring: "self-reported; no automatic reasoning score",
      },
      items: items.map((item) => {
        const content = getChallengeVersionContent(item.challenge_id, item.content_version);
        return {
          id: item.id,
          position: item.position,
          submitted: Boolean(item.submitted_at),
          reasoning: item.reasoning,
          solution: item.solution,
          alternatives: item.alternatives,
          selectedOption: item.selected_option,
          followUpResponse: item.follow_up_response,
          isCorrect: item.submitted_at && content.evaluationMode === "multiple-choice"
            ? Boolean(item.is_correct)
            : null,
          selfAssessment: item.self_assessment_json
            ? JSON.parse(item.self_assessment_json)
            : null,
          challenge: publicChallengeContent(content, { reveal: Boolean(item.submitted_at) }),
          followUpQuestion: item.follow_up_question,
          unexpectedConstraint: item.unexpected_constraint,
        };
      }),
    };
    return response;
  }

  function ensureChallengeSession(request, response) {
    let token = readNamedCookie(request, CHALLENGE_COOKIE_NAME);
    if (!token) {
      token = randomBytes(32).toString("base64url");
      response.append(
        "Set-Cookie",
        `${CHALLENGE_COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000${request.secure ? "; Secure" : ""}`,
      );
    }
    return hashToken(token);
  }

  function buildResult(attempt, timeTaken) {
    const questions = attemptQuestions.all(attempt.id);
    const getSubmission = db.prepare(
      "SELECT selected_option, is_correct FROM submissions WHERE quiz_id = ? AND question_id = ?",
    );
    let points = 0;
    let correct = 0;
    let skipped = 0;
    const totalPoints = questions.reduce((sum, question) => sum + question.points, 0);
    const review = questions.map((question) => {
      const submission = getSubmission.get(attempt.id, question.id);
      const isSkipped = !submission || submission.selected_option === null;
      const isCorrect = Boolean(submission?.is_correct);
      if (isSkipped) skipped += 1;
      if (isCorrect) {
        correct += 1;
        points += question.points;
      }
      return {
        ...publicQuestion(question),
        selectedAnswer: submission?.selected_option || "",
        correctAnswer: question.correct_answer,
        explanation: question.explanation,
        isCorrect,
        skipped: isSkipped,
      };
    });
    return {
      quizId: attempt.id,
      questions: review,
      stats: {
        correct,
        wrong: questions.length - correct - skipped,
        skipped,
        points,
        totalPoints,
        percentage: totalPoints ? Math.round((points / totalPoints) * 100) : 0,
      },
      timeTaken,
    };
  }

  app.get("/api/quizzes/current", (request, response) => {
    const token = readCookie(request);
    if (!token) return response.json({ attempt: null });
    const attempt = getCurrentAttempt.get(hashToken(token));
    if (!attempt) return response.json({ attempt: null });

    if (attempt.status === "finished") {
      const result = buildResult(attempt, attempt.time_taken || 0);
      return response.json({
        attempt: { status: "finished", quizId: attempt.id, result },
      });
    }

    const feedback = {};
    const submissions = db.prepare(`
      SELECT s.question_id, s.selected_option, s.is_correct,
             q.correct_answer, q.explanation
      FROM submissions s
      JOIN questions q ON q.id = s.question_id
      WHERE s.quiz_id = ?
    `).all(attempt.id);
    for (const submission of submissions) {
      feedback[submission.question_id] = submission.selected_option === null
        ? { questionId: submission.question_id, skipped: true }
        : {
            questionId: submission.question_id,
            selectedOption: submission.selected_option,
            isCorrect: Boolean(submission.is_correct),
            correctAnswer: submission.correct_answer,
            explanation: submission.explanation,
          };
    }
    return response.json({
      attempt: {
        status: "active",
        quizId: attempt.id,
        questions: attemptQuestions.all(attempt.id).map(publicQuestion),
        feedback,
        startedAt: attempt.started_at,
        elapsedSeconds: Math.max(
          0,
          Math.floor((Date.now() - Date.parse(`${attempt.started_at.replace(" ", "T")}Z`)) / 1000),
        ),
      },
    });
  });

  app.get("/api/categories", (_request, response) => {
    const rows = db
      .prepare(
        `SELECT category, COUNT(*) AS questionCount,
                SUM(points) AS points, MIN(id) AS firstQuestionId
         FROM questions
         GROUP BY category
         ORDER BY firstQuestionId`,
      )
      .all();
    response.json(
      rows.map((row) => ({
        name: row.category,
        questionCount: row.questionCount,
        points: row.points,
      })),
    );
  });

  app.post("/api/bookmarks", (request, response) => {
    const { ids } = request.body || {};
    if (
      !Array.isArray(ids) ||
      ids.length > MAX_BOOKMARK_IDS ||
      ids.some((id) => !Number.isSafeInteger(id) || id < 1)
    ) {
      return errorResponse(
        response,
        400,
        `Bookmark IDs must be positive integers; send at most ${MAX_BOOKMARK_IDS}.`,
      );
    }
    if (!ids.length) return response.json([]);

    const requestedIds = [...new Set(ids)];
    const placeholders = requestedIds.map(() => "?").join(", ");
    const rows = db
      .prepare(
        `SELECT id, question, correct_answer, explanation, category, points
         FROM questions WHERE id IN (${placeholders})`,
      )
      .all(...requestedIds);
    const recordsById = new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          question: row.question,
          correctAnswer: row.correct_answer,
          explanation: row.explanation,
          category: row.category,
          points: row.points,
        },
      ]),
    );
    return response.json(
      requestedIds.flatMap((id) => {
        const record = recordsById.get(id);
        return record ? [record] : [];
      }),
    );
  });

  app.post("/api/quizzes", (request, response) => {
    const { category = "All", difficulty = "All", random = false } =
      request.body || {};
    if (
      typeof category !== "string" ||
      typeof difficulty !== "string" ||
      typeof random !== "boolean" ||
      !["All", ...db.prepare("SELECT DISTINCT category FROM questions").all().map((row) => row.category)].includes(category) ||
      !["All", "Easy", "Medium", "Hard"].includes(difficulty)
    ) {
      return errorResponse(response, 400, "Invalid quiz filters.");
    }

    let rows = getQuestions
      .all()
      .filter(
        (row) =>
          (category === "All" || row.category === category) &&
          (difficulty === "All" || row.difficulty === difficulty),
      );
    if (random) {
      rows = rows
        .map((row) => ({ row, sort: randomBytes(8).readBigUInt64BE() }))
        .sort((first, second) =>
          first.sort < second.sort ? -1 : first.sort > second.sort ? 1 : 0,
        )
        .map(({ row }) => row);
    }
    if (!rows.length)
      return errorResponse(response, 400, "No questions match these filters.");

    const quizId = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const createAttempt = db.transaction(() => {
      db.prepare(
        "INSERT INTO quiz_attempts (id, token_hash) VALUES (?, ?)",
      ).run(quizId, hashToken(token));
      const addQuestion = db.prepare(
        "INSERT INTO quiz_questions (quiz_id, question_id, position) VALUES (?, ?, ?)",
      );
      rows.forEach((row, index) => addQuestion.run(quizId, row.id, index));
    });
    createAttempt();

    response.setHeader(
      "Set-Cookie",
      `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400${request.secure ? "; Secure" : ""}`,
    );
    return response.status(201).json({
      quizId,
      questions: rows.map(publicQuestion),
    });
  });

  function ownedAttempt(request, response) {
    const token = readCookie(request);
    if (!token) {
      errorResponse(response, 401, "Quiz session is missing or invalid.");
      return null;
    }
    const attempt = getAttempt.get(request.params.quizId, hashToken(token));
    if (!attempt) {
      errorResponse(response, 404, "Quiz attempt was not found.");
      return null;
    }
    if (attempt.status !== "active") {
      errorResponse(response, 409, "This quiz attempt is already finished.");
      return null;
    }
    return attempt;
  }

  app.post("/api/quizzes/:quizId/answers", (request, response) => {
    const attempt = ownedAttempt(request, response);
    if (!attempt) return;
    const { questionId, selectedOption } = request.body || {};
    if (!Number.isSafeInteger(questionId) || questionId < 1) {
      return errorResponse(response, 400, "A valid questionId is required.");
    }
    const row = getQuestion.get(questionId);
    const membership = db
      .prepare(
        "SELECT 1 FROM quiz_questions WHERE quiz_id = ? AND question_id = ?",
      )
      .get(attempt.id, questionId);
    if (!row || !membership)
      return errorResponse(response, 404, "Question is not in this quiz.");

    const isSkipped = selectedOption === null || selectedOption === "";
    if (
      !isSkipped &&
      (typeof selectedOption !== "string" ||
        !JSON.parse(row.options_json).includes(selectedOption))
    ) {
      return errorResponse(response, 400, "Selected option is not valid.");
    }
    const alreadySubmitted = db
      .prepare(
        "SELECT 1 FROM submissions WHERE quiz_id = ? AND question_id = ?",
      )
      .get(attempt.id, questionId);
    if (alreadySubmitted)
      return errorResponse(response, 409, "This question was already submitted.");

    const correct = !isSkipped && selectedOption === row.correct_answer;
    db.prepare(
      "INSERT INTO submissions (quiz_id, question_id, selected_option, is_correct) VALUES (?, ?, ?, ?)",
    ).run(attempt.id, questionId, isSkipped ? null : selectedOption, isSkipped ? null : Number(correct));
    if (isSkipped)
      return response.json({ questionId, skipped: true });
    return response.json({
      questionId,
      selectedOption,
      isCorrect: correct,
      correctAnswer: row.correct_answer,
      explanation: row.explanation,
    });
  });

  app.post("/api/quizzes/:quizId/finish", (request, response) => {
    const token = readCookie(request);
    if (!token) return errorResponse(response, 401, "Quiz session is missing or invalid.");
    const attempt = getAttempt.get(request.params.quizId, hashToken(token));
    if (!attempt) return errorResponse(response, 404, "Quiz attempt was not found.");
    if (attempt.status === "finished") {
      return response.json(buildResult(attempt, attempt.time_taken || 0));
    }
    const timeTaken = Number.isSafeInteger(request.body?.timeTaken) && request.body.timeTaken >= 0
      ? request.body.timeTaken
      : 0;
    db.prepare(
      "UPDATE quiz_attempts SET status = 'finished', finished_at = CURRENT_TIMESTAMP, time_taken = ? WHERE id = ?",
    ).run(timeTaken, attempt.id);
    const result = buildResult({ ...attempt, status: "finished" }, timeTaken);
    return response.json(result);
  });

  app.get("/api/challenges/areas", (_request, response) => {
    const areas = db.prepare(`
      SELECT area, COUNT(*) AS challengeCount,
             COUNT(DISTINCT technical_domain) AS domainCount
      FROM challenges
      WHERE status = 'published' AND review_status = 'approved'
      GROUP BY area
      ORDER BY CASE area
        WHEN 'logical-thinking' THEN 1
        WHEN 'creative-thinking' THEN 2
        ELSE 3
      END
    `).all();
    return response.json(areas);
  });

  app.get("/api/challenges", (request, response) => {
    const { area, difficulty, domain, type, subcategory, q } = request.query;
    const filters = [];
    const values = [];
    const supportedAreas = [
      "logical-thinking",
      "creative-thinking",
      "problem-solving",
    ];
    const supportedDifficulties = ["beginner", "intermediate", "advanced", "expert"];
    const query = typeof q === "string" ? q.trim() : "";
    if (area !== undefined && !supportedAreas.includes(area)) {
      return errorResponse(response, 400, "Invalid challenge area.");
    }
    if (difficulty !== undefined && !supportedDifficulties.includes(difficulty)) {
      return errorResponse(response, 400, "Invalid challenge difficulty.");
    }
    for (const [value, field, column, maxLength] of [
      [domain, "domain", "technical_domain", 100],
      [type, "type", "challenge_type", 80],
      [subcategory, "subcategory", "subcategory", 100],
    ]) {
      if (value !== undefined) {
        if (typeof value !== "string" || value.length > maxLength) {
          return errorResponse(response, 400, `Invalid challenge ${field}.`);
        }
        filters.push(`${column} = ?`);
        values.push(value);
      }
    }
    if (query.length > 120) return errorResponse(response, 400, "Search query is too long.");
    if (area) {
      filters.push("area = ?");
      values.push(area);
    }
    if (difficulty) {
      filters.push("difficulty = ?");
      values.push(difficulty);
    }
    if (query) {
      const terms = query.match(/[A-Za-z0-9]+/g) || [];
      if (terms.length) {
        filters.push("rowid IN (SELECT rowid FROM challenges_fts WHERE challenges_fts MATCH ?)");
        values.push(terms.map((term) => `"${term}"*`).join(" AND "));
      } else {
        filters.push("0");
      }
    }
    const limitValue = request.query.limit === undefined ? 30 : Number(request.query.limit);
    const offsetValue = request.query.offset === undefined ? 0 : Number(request.query.offset);
    if (
      !Number.isSafeInteger(limitValue) ||
      limitValue < 1 ||
      limitValue > 100 ||
      !Number.isSafeInteger(offsetValue) ||
      offsetValue < 0
    ) {
      return errorResponse(response, 400, "Invalid challenge page size or offset.");
    }
    const where = ["status = 'published'", "review_status = 'approved'", ...filters].join(" AND ");
    const count = db.prepare(`SELECT COUNT(*) AS total FROM challenges WHERE ${where}`).get(...values);
    const sessionHash = ensureChallengeSession(request, response);
    const rows = db.prepare(`
      SELECT c.*, EXISTS (
        SELECT 1 FROM challenge_bookmarks b
        WHERE b.challenge_id = c.id AND b.session_hash = ?
      ) AS is_bookmarked
      FROM challenges c
      WHERE ${where}
      ORDER BY CASE c.difficulty
        WHEN 'beginner' THEN 1
        WHEN 'intermediate' THEN 2
        WHEN 'advanced' THEN 3
        ELSE 4
      END, c.title
      LIMIT ? OFFSET ?
    `).all(sessionHash, ...values, limitValue, offsetValue);
    return response.json({
      challenges: rows.map((row) => ({
        ...publicChallenge(row),
        isBookmarked: Boolean(row.is_bookmarked),
      })),
      total: count.total,
      limit: limitValue,
      offset: offsetValue,
    });
  });

  app.get("/api/challenges/:slug", (request, response) => {
    const row = getChallengeRow.get(request.params.slug);
    if (!row) return errorResponse(response, 404, "Challenge was not found.");
    return response.json({ challenge: publicChallenge(row) });
  });

  app.post("/api/challenges/:slug/attempts", (request, response) => {
    const challenge = getChallengeRow.get(request.params.slug);
    if (!challenge) return errorResponse(response, 404, "Challenge was not found.");
    const sessionHash = ensureChallengeSession(request, response);
    let attempt = db.prepare(`
      SELECT * FROM challenge_attempts
      WHERE session_hash = ? AND challenge_id = ? AND status = 'active'
      ORDER BY started_at DESC LIMIT 1
    `).get(sessionHash, challenge.id);
    if (!attempt && request.body?.retry !== true) {
      attempt = db.prepare(`
        SELECT * FROM challenge_attempts
        WHERE session_hash = ? AND challenge_id = ? AND status = 'submitted'
        ORDER BY submitted_at DESC, rowid DESC LIMIT 1
      `).get(sessionHash, challenge.id);
    }
    if (!attempt) {
      const id = randomUUID();
      db.prepare(`
        INSERT INTO challenge_attempts (id, challenge_id, session_hash, content_version)
        VALUES (?, ?, ?, ?)
      `).run(id, challenge.id, sessionHash, challenge.content_version);
      attempt = db.prepare("SELECT * FROM challenge_attempts WHERE id = ?").get(id);
    }
    return response.status(200).json({
      attempt: getChallengeAttemptResponse(attempt),
      challenge: publicChallengeContent(getChallengeVersionContent(
        attempt.challenge_id,
        attempt.content_version,
      )),
    });
  });

  app.get("/api/challenge-attempts/:attemptId", (request, response) => {
    const attempt = getOwnedChallengeAttempt(request, response);
    if (!attempt) return;
    const content = getChallengeVersionContent(attempt.challenge_id, attempt.content_version);
    return response.json({
      attempt: getChallengeAttemptResponse(attempt),
      challenge: publicChallengeContent(content, { reveal: attempt.status === "submitted" }),
    });
  });

  app.put("/api/challenge-attempts/:attemptId", (request, response) => {
    const attempt = getOwnedChallengeAttempt(request, response);
    if (!attempt) return;
    if (attempt.status !== "active") {
      return errorResponse(response, 409, "This challenge attempt is already submitted.");
    }
    const content = getChallengeVersionContent(attempt.challenge_id, attempt.content_version);
    let reasoning;
    let solution;
    let alternatives;
    try {
      reasoning = textField(request.body?.reasoning ?? attempt.draft_reasoning, "Reasoning");
      solution = textField(request.body?.solution ?? attempt.draft_solution, "Solution");
      alternatives = textField(request.body?.alternatives ?? attempt.draft_alternatives, "Alternatives");
    } catch (validationError) {
      return errorResponse(response, 400, validationError.message);
    }
    const selectedOption = request.body?.selectedOption === ""
      ? null
      : request.body?.selectedOption ?? attempt.selected_option;
    if (
      selectedOption !== null &&
      (typeof selectedOption !== "string" ||
        !content.options.includes(selectedOption))
    ) {
      return errorResponse(response, 400, "Selected option is not valid for this challenge.");
    }
    db.prepare(`
      UPDATE challenge_attempts
      SET draft_reasoning = ?, draft_solution = ?, draft_alternatives = ?,
          selected_option = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(reasoning, solution, alternatives, selectedOption, attempt.id);
    return response.json({ saved: true });
  });

  app.post("/api/challenge-attempts/:attemptId/hints/:hintNumber", (request, response) => {
    const attempt = getOwnedChallengeAttempt(request, response);
    if (!attempt) return;
    if (attempt.status !== "active") {
      return errorResponse(response, 409, "Hints are unavailable after submitting this attempt.");
    }
    const hintNumber = Number(request.params.hintNumber);
    if (!Number.isSafeInteger(hintNumber) || hintNumber < 1) {
      return errorResponse(response, 400, "Hint number must be a positive integer.");
    }
    const hintText = getChallengeVersionContent(
      attempt.challenge_id,
      attempt.content_version,
    ).hints[hintNumber - 1];
    const hint = hintText ? { hint_order: hintNumber, hint: hintText } : null;
    if (!hint) return errorResponse(response, 404, "Hint was not found.");
    if (hintNumber > attempt.hints_revealed + 1) {
      return errorResponse(response, 409, "Reveal hints in order.");
    }
    if (hintNumber > attempt.hints_revealed) {
      db.prepare(`
        UPDATE challenge_attempts
        SET hints_revealed = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).run(hintNumber, attempt.id);
    }
    return response.json(hint);
  });

  app.post("/api/challenge-attempts/:attemptId/submit", (request, response) => {
    const attempt = getOwnedChallengeAttempt(request, response);
    if (!attempt) return;
    const content = getChallengeVersionContent(attempt.challenge_id, attempt.content_version);
    if (attempt.status === "submitted") {
      return response.json(getChallengeAttemptResponse(attempt));
    }

    let reasoning;
    let solution;
    let alternatives;
    try {
      reasoning = textField(request.body?.reasoning ?? attempt.draft_reasoning, "Reasoning");
      solution = textField(request.body?.solution ?? attempt.draft_solution, "Solution");
      alternatives = textField(request.body?.alternatives ?? attempt.draft_alternatives, "Alternatives");
    } catch (validationError) {
      return errorResponse(response, 400, validationError.message);
    }
    const selectedOption = request.body?.selectedOption === ""
      ? null
      : request.body?.selectedOption ?? attempt.selected_option;
    if (content.evaluationMode === "multiple-choice") {
      if (!content.options.includes(selectedOption)) {
        return errorResponse(response, 400, "Choose a valid answer before submitting.");
      }
    } else if (!solution) {
      return errorResponse(response, 400, "Write a proposed solution before submitting.");
    }

    db.prepare(`
      UPDATE challenge_attempts
      SET status = 'submitted', draft_reasoning = ?, draft_solution = ?,
          draft_alternatives = ?, selected_option = ?, submitted_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(reasoning, solution, alternatives, selectedOption, attempt.id);
    const submitted = db.prepare("SELECT * FROM challenge_attempts WHERE id = ?").get(attempt.id);
    return response.json({
      ...getChallengeAttemptResponse(submitted),
      rubric: content.evaluationMode === "guided-rubric"
        ? RUBRIC_CRITERIA.map((id) => ({
            id,
            label: RUBRIC_LABELS[id],
            levels: RUBRIC_LEVELS,
          }))
        : [],
    });
  });

  app.put("/api/challenge-attempts/:attemptId/assessment", (request, response) => {
    const attempt = getOwnedChallengeAttempt(request, response);
    if (!attempt) return;
    const content = getChallengeVersionContent(attempt.challenge_id, attempt.content_version);
    if (attempt.status !== "submitted" || content.evaluationMode !== "guided-rubric") {
      return errorResponse(response, 409, "Self-assessment is only available after an open-ended submission.");
    }
    const assessment = request.body?.assessment;
    if (
      !assessment ||
      typeof assessment !== "object" ||
      Array.isArray(assessment) ||
      Object.keys(assessment).length !== RUBRIC_CRITERIA.length ||
      RUBRIC_CRITERIA.some((criterion) =>
        !Number.isSafeInteger(assessment[criterion]) ||
        assessment[criterion] < 0 ||
        assessment[criterion] > 3
      )
    ) {
      return errorResponse(response, 400, "Provide a 0-3 self-rating for every rubric criterion.");
    }
    db.prepare(`
      UPDATE challenge_attempts
      SET self_assessment_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(JSON.stringify(assessment), attempt.id);
    return response.json({ saved: true, assessment });
  });

  app.get("/api/bookmarks/challenges", (request, response) => {
    const sessionHash = ensureChallengeSession(request, response);
    const bookmarks = db.prepare(`
      SELECT c.id, c.slug, c.title, c.area, c.subcategory, c.difficulty,
             c.challenge_type AS challengeType, c.technical_domain AS technicalDomain,
             c.description, b.created_at AS bookmarkedAt
      FROM challenge_bookmarks b
      JOIN challenges c ON c.id = b.challenge_id
      WHERE b.session_hash = ? AND c.status = 'published' AND c.review_status = 'approved'
      ORDER BY b.created_at DESC
    `).all(sessionHash);
    return response.json({ bookmarks });
  });

  app.put("/api/bookmarks/challenges/:challengeId", (request, response) => {
    const { bookmarked } = request.body || {};
    if (typeof bookmarked !== "boolean") {
      return errorResponse(response, 400, "bookmarked must be a boolean.");
    }
    const challenge = getChallengeById.get(request.params.challengeId);
    if (!challenge) return errorResponse(response, 404, "Challenge was not found.");
    const sessionHash = ensureChallengeSession(request, response);
    if (bookmarked) {
      db.prepare(`
        INSERT OR IGNORE INTO challenge_bookmarks (session_hash, challenge_id)
        VALUES (?, ?)
      `).run(sessionHash, challenge.id);
    } else {
      db.prepare(`
        DELETE FROM challenge_bookmarks WHERE session_hash = ? AND challenge_id = ?
      `).run(sessionHash, challenge.id);
    }
    return response.json({ challengeId: challenge.id, bookmarked });
  });

  app.get("/api/progress", (request, response) => {
    const sessionHash = ensureChallengeSession(request, response);
    return response.json(buildProgress(db, sessionHash));
  });

  app.get("/api/recommendations", (request, response) => {
    const sessionHash = ensureChallengeSession(request, response);
    return response.json(buildRecommendations(db, sessionHash));
  });

  app.post("/api/interviews", (request, response) => {
    const durationMinutes = request.body?.durationMinutes;
    if (![15, 30, 45].includes(durationMinutes)) {
      return errorResponse(response, 400, "durationMinutes must be 15, 30, or 45.");
    }
    const sessionHash = ensureChallengeSession(request, response);
    const progress = buildProgress(db, sessionHash);
    const accuracy = progress.objective.accuracy;
    const startingDifficulty = progress.objective.scored < 3 || accuracy === null
      ? 0
      : accuracy >= 90
        ? 2
        : accuracy >= 70
          ? 1
          : 0;
    const difficultyOrder = ["beginner", "intermediate", "advanced", "expert"];
    const completedIds = new Set(progress.completedIds);
    const selectedIds = new Set();
    const areas = ["logical-thinking", "creative-thinking", "problem-solving"];
    const candidates = db.prepare(`
      SELECT * FROM challenges
      WHERE status = 'published' AND review_status = 'approved'
        AND interview_follow_up <> '' AND interview_constraint <> ''
      ORDER BY title
    `).all();
    const chosen = [];
    for (let position = 0; position < areas.length; position += 1) {
      const area = areas[position];
      const desiredDifficulty = difficultyOrder[
        Math.min(difficultyOrder.length - 1, startingDifficulty + position)
      ];
      const desiredIndex = difficultyOrder.indexOf(desiredDifficulty);
      const available = candidates
        .filter((candidate) => candidate.area === area && !selectedIds.has(candidate.id))
        .sort((first, second) => {
          const firstCompleted = completedIds.has(first.id) ? 1 : 0;
          const secondCompleted = completedIds.has(second.id) ? 1 : 0;
          return firstCompleted - secondCompleted ||
            Math.abs(difficultyOrder.indexOf(first.difficulty) - desiredIndex) -
              Math.abs(difficultyOrder.indexOf(second.difficulty) - desiredIndex) ||
            first.title.localeCompare(second.title);
        });
      if (!available.length) {
        return errorResponse(response, 503, `No approved interview challenge is available for ${area}.`);
      }
      chosen.push(available[0]);
      selectedIds.add(available[0].id);
    }

    const interviewId = randomUUID();
    const now = Date.now();
    const deadlineAt = new Date(now + durationMinutes * 60 * 1000).toISOString();
    const saveInterview = db.transaction(() => {
      db.prepare(`
        INSERT INTO mock_interview_sessions
          (id, session_hash, duration_seconds, started_at, deadline_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        interviewId,
        sessionHash,
        durationMinutes * 60,
        new Date(now).toISOString(),
        deadlineAt,
      );
      const insertItem = db.prepare(`
        INSERT INTO mock_interview_items
          (id, session_id, challenge_id, content_version, position,
           follow_up_question, unexpected_constraint)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      chosen.forEach((challenge, index) => {
        insertItem.run(
          randomUUID(),
          interviewId,
          challenge.id,
          challenge.content_version,
          index + 1,
          challenge.interview_follow_up,
          challenge.interview_constraint,
        );
      });
    });
    saveInterview();
    const interview = db.prepare("SELECT * FROM mock_interview_sessions WHERE id = ?").get(interviewId);
    return response.status(201).json(getInterviewResponse(interview));
  });

  app.get("/api/interviews", (request, response) => {
    const sessionHash = ensureChallengeSession(request, response);
    const interviews = db.prepare(`
      SELECT s.id, s.status, s.duration_seconds AS durationSeconds,
             s.started_at AS startedAt, s.completed_at AS completedAt,
             COUNT(i.id) AS questionCount,
             SUM(CASE WHEN i.submitted_at IS NOT NULL THEN 1 ELSE 0 END) AS completedCount
      FROM mock_interview_sessions s
      LEFT JOIN mock_interview_items i ON i.session_id = s.id
      WHERE s.session_hash = ?
      GROUP BY s.id
      ORDER BY s.started_at DESC
    `).all(sessionHash);
    return response.json({ interviews });
  });

  app.get("/api/interviews/:interviewId", (request, response) => {
    const token = readNamedCookie(request, CHALLENGE_COOKIE_NAME);
    if (!token) return errorResponse(response, 401, "Challenge session is missing or invalid.");
    const interview = getInterviewSession(request.params.interviewId, hashToken(token));
    if (!interview) return errorResponse(response, 404, "Interview session was not found.");
    return response.json(getInterviewResponse(interview));
  });

  app.put("/api/interviews/:interviewId/items/:itemId", (request, response) => {
    const token = readNamedCookie(request, CHALLENGE_COOKIE_NAME);
    if (!token) return errorResponse(response, 401, "Challenge session is missing or invalid.");
    const interview = getInterviewSession(request.params.interviewId, hashToken(token));
    if (!interview) return errorResponse(response, 404, "Interview session was not found.");
    if (interview.status !== "active") {
      return errorResponse(response, 409, "This interview is no longer active.");
    }
    const item = db.prepare(`
      SELECT * FROM mock_interview_items WHERE id = ? AND session_id = ?
    `).get(request.params.itemId, interview.id);
    const current = db.prepare(`
      SELECT * FROM mock_interview_items
      WHERE session_id = ? AND submitted_at IS NULL ORDER BY position LIMIT 1
    `).get(interview.id);
    if (!item || !current || current.id !== item.id) {
      return errorResponse(response, 409, "Only the current interview question can be edited.");
    }
    const content = getChallengeVersionContent(item.challenge_id, item.content_version);
    let reasoning;
    let solution;
    let alternatives;
    let followUpResponse;
    try {
      reasoning = textField(request.body?.reasoning ?? item.reasoning, "Reasoning");
      solution = textField(request.body?.solution ?? item.solution, "Solution");
      alternatives = textField(request.body?.alternatives ?? item.alternatives, "Alternatives");
      followUpResponse = textField(
        request.body?.followUpResponse ?? item.follow_up_response,
        "Follow-up response",
      );
    } catch (validationError) {
      return errorResponse(response, 400, validationError.message);
    }
    const selectedOption = request.body?.selectedOption === ""
      ? null
      : request.body?.selectedOption ?? item.selected_option;
    if (selectedOption !== null && !content.options.includes(selectedOption)) {
      return errorResponse(response, 400, "Selected option is not valid for this question.");
    }
    db.prepare(`
      UPDATE mock_interview_items
      SET reasoning = ?, solution = ?, alternatives = ?, selected_option = ?,
          follow_up_response = ?
      WHERE id = ?
    `).run(reasoning, solution, alternatives, selectedOption, followUpResponse, item.id);
    return response.json({ saved: true });
  });

  app.post("/api/interviews/:interviewId/items/:itemId/submit", (request, response) => {
    const token = readNamedCookie(request, CHALLENGE_COOKIE_NAME);
    if (!token) return errorResponse(response, 401, "Challenge session is missing or invalid.");
    const interview = getInterviewSession(request.params.interviewId, hashToken(token));
    if (!interview) return errorResponse(response, 404, "Interview session was not found.");
    if (interview.status !== "active") {
      return errorResponse(response, 409, "This interview is no longer active.");
    }
    const item = db.prepare(`
      SELECT * FROM mock_interview_items WHERE id = ? AND session_id = ?
    `).get(request.params.itemId, interview.id);
    const current = db.prepare(`
      SELECT * FROM mock_interview_items
      WHERE session_id = ? AND submitted_at IS NULL ORDER BY position LIMIT 1
    `).get(interview.id);
    if (!item || !current || current.id !== item.id) {
      return errorResponse(response, 409, "Only the current interview question can be submitted.");
    }
    const content = getChallengeVersionContent(item.challenge_id, item.content_version);
    let reasoning;
    let solution;
    let alternatives;
    let followUpResponse;
    try {
      reasoning = textField(request.body?.reasoning ?? item.reasoning, "Reasoning");
      solution = textField(request.body?.solution ?? item.solution, "Solution");
      alternatives = textField(request.body?.alternatives ?? item.alternatives, "Alternatives");
      followUpResponse = textField(
        request.body?.followUpResponse ?? item.follow_up_response,
        "Follow-up response",
      );
    } catch (validationError) {
      return errorResponse(response, 400, validationError.message);
    }
    const selectedOption = request.body?.selectedOption === ""
      ? null
      : request.body?.selectedOption ?? item.selected_option;
    if (content.evaluationMode === "multiple-choice") {
      if (!content.options.includes(selectedOption)) {
        return errorResponse(response, 400, "Choose a valid answer before submitting.");
      }
    } else if (!solution) {
      return errorResponse(response, 400, "Write a proposed solution before submitting.");
    }
    if (!followUpResponse) {
      return errorResponse(response, 400, "Answer the follow-up question before continuing.");
    }
    const isCorrect = content.evaluationMode === "multiple-choice"
      ? Number(selectedOption === content.expectedAnswer)
      : null;
    const submitItem = db.transaction(() => {
      db.prepare(`
        UPDATE mock_interview_items
        SET reasoning = ?, solution = ?, alternatives = ?, selected_option = ?,
            follow_up_response = ?, is_correct = ?, submitted_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(
        reasoning,
        solution,
        alternatives,
        selectedOption,
        followUpResponse,
        isCorrect,
        item.id,
      );
      const remaining = db.prepare(`
        SELECT COUNT(*) AS count FROM mock_interview_items
        WHERE session_id = ? AND submitted_at IS NULL
      `).get(interview.id).count;
      if (remaining === 0) {
        db.prepare(`
          UPDATE mock_interview_sessions
          SET status = 'completed', completed_at = CURRENT_TIMESTAMP
          WHERE id = ? AND status = 'active'
        `).run(interview.id);
      }
    });
    submitItem();
    const updated = db.prepare("SELECT * FROM mock_interview_sessions WHERE id = ?").get(interview.id);
    return response.json(getInterviewResponse(updated));
  });

  app.put("/api/interviews/:interviewId/items/:itemId/assessment", (request, response) => {
    const token = readNamedCookie(request, CHALLENGE_COOKIE_NAME);
    if (!token) return errorResponse(response, 401, "Challenge session is missing or invalid.");
    const interview = getInterviewSession(request.params.interviewId, hashToken(token));
    if (!interview) return errorResponse(response, 404, "Interview session was not found.");
    if (interview.status === "expired") {
      return errorResponse(response, 409, "Expired interviews cannot be assessed.");
    }
    const item = db.prepare(`
      SELECT * FROM mock_interview_items WHERE id = ? AND session_id = ?
    `).get(request.params.itemId, interview.id);
    if (!item?.submitted_at) {
      return errorResponse(response, 409, "Submit this question before assessing it.");
    }
    const content = getChallengeVersionContent(item.challenge_id, item.content_version);
    if (content.evaluationMode !== "guided-rubric") {
      return errorResponse(response, 400, "Self-assessment is only available for open-ended questions.");
    }
    const assessment = request.body?.assessment;
    if (!assessment || typeof assessment !== "object" || Array.isArray(assessment)) {
      return errorResponse(response, 400, "assessment must be an object of rubric ratings.");
    }
    const allowed = new Set(RUBRIC_CRITERIA);
    const entries = Object.entries(assessment);
    if (
      entries.length !== RUBRIC_CRITERIA.length ||
      entries.some(([criterion, value]) =>
        !allowed.has(criterion) || !Number.isSafeInteger(value) || value < 0 || value > 3)
    ) {
      return errorResponse(response, 400, "Provide a rating from 0 to 3 for every rubric criterion.");
    }
    db.prepare(`
      UPDATE mock_interview_items SET self_assessment_json = ? WHERE id = ?
    `).run(JSON.stringify(assessment), item.id);
    const updated = db.prepare("SELECT * FROM mock_interview_sessions WHERE id = ?").get(interview.id);
    return response.json(getInterviewResponse(updated));
  });

  app.post("/api/interviews/:interviewId/finish", (request, response) => {
    const token = readNamedCookie(request, CHALLENGE_COOKIE_NAME);
    if (!token) return errorResponse(response, 401, "Challenge session is missing or invalid.");
    const interview = getInterviewSession(request.params.interviewId, hashToken(token));
    if (!interview) return errorResponse(response, 404, "Interview session was not found.");
    if (interview.status === "active") {
      db.prepare(`
        UPDATE mock_interview_sessions
        SET status = 'completed', completed_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'active'
      `).run(interview.id);
    }
    const updated = db.prepare("SELECT * FROM mock_interview_sessions WHERE id = ?").get(interview.id);
    return response.json(getInterviewResponse(updated));
  });

  app.use("/api", (_request, response) =>
    errorResponse(response, 404, "API endpoint not found."),
  );

  if (serveClient) {
    const root = fileURLToPath(new URL("../", import.meta.url));
    const dist = path.join(root, "dist");
    if (existsSync(dist)) {
      app.use(express.static(dist));
      app.get("*path", (_request, response) =>
        response.sendFile(path.join(dist, "index.html")),
      );
    }
  }

  return app;
}
