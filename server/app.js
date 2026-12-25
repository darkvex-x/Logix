import { createHash, randomBytes, randomUUID } from "node:crypto";
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const COOKIE_NAME = "logix_quiz_session";
const MAX_BOOKMARK_IDS = 100;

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
