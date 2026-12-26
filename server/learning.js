const AREA_ORDER = [
  "logical-thinking",
  "creative-thinking",
  "problem-solving",
];
const DIFFICULTIES = ["beginner", "intermediate", "advanced", "expert"];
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

function assessmentValues(value) {
  if (!value) return [];
  try {
    const assessment = JSON.parse(value);
    return RUBRIC_CRITERIA
      .map((criterion) => assessment[criterion])
      .filter((score) => Number.isSafeInteger(score) && score >= 0 && score <= 3);
  } catch {
    return [];
  }
}

function rounded(value, places = 1) {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
}

function readLearningData(db, sessionHash) {
  const challenges = db.prepare(`
    SELECT id, slug, title, area, difficulty, technical_domain AS technicalDomain,
           evaluation_mode AS evaluationMode, expected_answer AS expectedAnswer,
           content_version AS contentVersion
    FROM challenges
    WHERE status = 'published' AND review_status = 'approved'
    ORDER BY CASE area
      WHEN 'logical-thinking' THEN 1
      WHEN 'creative-thinking' THEN 2
      ELSE 3
    END, title
  `).all();
  const attempts = db.prepare(`
    SELECT a.id, a.challenge_id AS challengeId, a.status, a.selected_option AS selectedOption,
           a.self_assessment_json AS selfAssessment, a.started_at AS startedAt,
           a.updated_at AS updatedAt, a.submitted_at AS submittedAt,
           c.slug, c.title, c.area, c.difficulty, c.technical_domain AS technicalDomain,
           c.evaluation_mode AS evaluationMode, c.expected_answer AS expectedAnswer,
           r.content_json AS versionJson
    FROM challenge_attempts a
    JOIN challenges c ON c.id = a.challenge_id
    LEFT JOIN challenge_content_revisions r
      ON r.challenge_id = a.challenge_id AND r.content_version = a.content_version
    WHERE a.session_hash = ?
    ORDER BY COALESCE(a.submitted_at, a.updated_at) DESC, a.rowid DESC
  `).all(sessionHash).map((attempt) => {
    let version = null;
    if (attempt.versionJson) {
      try {
        version = JSON.parse(attempt.versionJson);
      } catch {
        version = null;
      }
    }
    const evaluationMode = version?.evaluationMode || attempt.evaluationMode;
    const selectedOption = attempt.selectedOption;
    const expectedAnswer = version?.expectedAnswer ?? attempt.expectedAnswer;
    const ratings = assessmentValues(attempt.selfAssessment);
    const isCorrect = attempt.status === "submitted" &&
      evaluationMode === "multiple-choice" &&
      selectedOption === expectedAnswer;
    const score = attempt.status !== "submitted"
      ? null
      : evaluationMode === "multiple-choice"
        ? Number(isCorrect)
        : ratings.length
          ? ratings.reduce((total, rating) => total + rating, 0) / (ratings.length * 3)
          : null;
    return {
      ...attempt,
      title: version?.title || attempt.title,
      slug: version?.slug || attempt.slug,
      area: version?.area || attempt.area,
      difficulty: version?.difficulty || attempt.difficulty,
      technicalDomain: version?.technicalDomain || attempt.technicalDomain,
      evaluationMode,
      expectedAnswer,
      isCorrect: attempt.status === "submitted" && evaluationMode === "multiple-choice"
        ? isCorrect
        : null,
      score,
      rubricValues: ratings,
    };
  });
  return { challenges, attempts };
}

function summarizeScores(attempts, key) {
  const submitted = attempts.filter((attempt) =>
    attempt.status === "submitted" &&
    attempt.score !== null &&
    (key === "area" || attempt.difficulty === key),
  );
  const correct = submitted.filter((attempt) =>
    attempt.evaluationMode === "multiple-choice" && attempt.isCorrect,
  ).length;
  const objectiveCount = submitted.filter((attempt) =>
    attempt.evaluationMode === "multiple-choice",
  ).length;
  const rubricValues = submitted.flatMap((attempt) => attempt.rubricValues);
  return {
    scored: submitted.length,
    objectiveCount,
    objectiveCorrect: correct,
    objectiveAccuracy: objectiveCount ? rounded((correct / objectiveCount) * 100) : null,
    rubricCount: rubricValues.length,
    rubricAverage: rubricValues.length
      ? rounded(rubricValues.reduce((total, value) => total + value, 0) / rubricValues.length)
      : null,
    score: submitted.length
      ? submitted.reduce((total, attempt) => total + attempt.score, 0) / submitted.length
      : null,
  };
}

export function buildProgress(db, sessionHash) {
  const { challenges, attempts } = readLearningData(db, sessionHash);
  const submitted = attempts.filter((attempt) => attempt.status === "submitted");
  const objectiveAttempts = submitted.filter((attempt) =>
    attempt.evaluationMode === "multiple-choice",
  );
  const objectiveCorrect = objectiveAttempts.filter((attempt) => attempt.isCorrect).length;
  const rubricValues = submitted.flatMap((attempt) => attempt.rubricValues);
  const completedIds = [...new Set(submitted.map((attempt) => attempt.challengeId))];
  const inProgressIds = [...new Set(
    attempts
      .filter((attempt) => attempt.status === "active")
      .filter((attempt) => !completedIds.includes(attempt.challengeId))
      .map((attempt) => attempt.challengeId),
  )];
  const attemptedIds = [...new Set(attempts.map((attempt) => attempt.challengeId))];
  const areaCounts = new Map();
  for (const area of AREA_ORDER) {
    const available = challenges.filter((challenge) => challenge.area === area);
    const areaAttempts = attempts.filter((attempt) => attempt.area === area);
    const areaSummary = summarizeScores(areaAttempts, "area");
    areaCounts.set(area, {
      area,
      available: available.length,
      attempted: new Set(areaAttempts.map((attempt) => attempt.challengeId)).size,
      completed: new Set(areaAttempts
        .filter((attempt) => attempt.status === "submitted")
        .map((attempt) => attempt.challengeId)).size,
      objectiveAccuracy: areaSummary.objectiveAccuracy,
      objectiveScored: areaSummary.objectiveCount,
      rubricAverage: areaSummary.rubricAverage,
      rubricRatings: areaSummary.rubricCount,
      scoredAttempts: areaSummary.scored,
      averageScore: areaSummary.score === null ? null : rounded(areaSummary.score * 100),
    });
  }
  const byDifficulty = DIFFICULTIES.map((difficulty) => {
    const available = challenges.filter((challenge) => challenge.difficulty === difficulty);
    const difficultyAttempts = attempts.filter((attempt) => attempt.difficulty === difficulty);
    const scoreSummary = summarizeScores(difficultyAttempts, difficulty);
    return {
      difficulty,
      available: available.length,
      attempted: new Set(difficultyAttempts.map((attempt) => attempt.challengeId)).size,
      completed: new Set(difficultyAttempts
        .filter((attempt) => attempt.status === "submitted")
        .map((attempt) => attempt.challengeId)).size,
      objectiveAccuracy: scoreSummary.objectiveAccuracy,
      objectiveScored: scoreSummary.objectiveCount,
      rubricAverage: scoreSummary.rubricAverage,
      rubricRatings: scoreSummary.rubricCount,
    };
  });
  const needsReview = submitted.filter((attempt) => {
    if (attempt.evaluationMode === "multiple-choice") return !attempt.isCorrect;
    if (!attempt.rubricValues.length) return true;
    return attempt.rubricValues.reduce((sum, score) => sum + score, 0) /
      attempt.rubricValues.length < 2;
  }).slice(0, 20).map((attempt) => ({
    id: attempt.id,
    challengeId: attempt.challengeId,
    slug: attempt.slug,
    title: attempt.title,
    area: attempt.area,
    difficulty: attempt.difficulty,
    reason: attempt.evaluationMode === "multiple-choice"
      ? "Review the reference explanation for this missed objective answer."
      : attempt.rubricValues.length
        ? "Your self-rating suggests revisiting the reference and constraints."
        : "Add a self-assessment to compare your open-ended response with the rubric.",
    submittedAt: attempt.submittedAt,
  }));
  const historyByDate = new Map();
  for (const attempt of submitted) {
    const date = attempt.submittedAt?.slice(0, 10);
    if (!date) continue;
    const day = historyByDate.get(date) || {
      date,
      submissions: 0,
      objectiveScored: 0,
      objectiveCorrect: 0,
      rubricRatings: [],
    };
    day.submissions += 1;
    if (attempt.evaluationMode === "multiple-choice") {
      day.objectiveScored += 1;
      if (attempt.isCorrect) day.objectiveCorrect += 1;
    }
    day.rubricRatings.push(...attempt.rubricValues);
    historyByDate.set(date, day);
  }
  const learningHistory = [...historyByDate.values()]
    .sort((first, second) => first.date.localeCompare(second.date))
    .slice(-90)
    .map((day) => ({
      date: day.date,
      submissions: day.submissions,
      objectiveScored: day.objectiveScored,
      objectiveAccuracy: day.objectiveScored
        ? rounded((day.objectiveCorrect / day.objectiveScored) * 100)
        : null,
      rubricAverage: day.rubricRatings.length
        ? rounded(day.rubricRatings.reduce((sum, score) => sum + score, 0) /
            day.rubricRatings.length)
        : null,
    }));
  const recent = attempts.slice(0, 5).map((attempt) => ({
    id: attempt.challengeId,
    attemptId: attempt.id,
    slug: attempt.slug,
    title: attempt.title,
    area: attempt.area,
    status: attempt.status,
    updatedAt: attempt.updatedAt,
    isCorrect: attempt.isCorrect,
  }));
  const bookmarkCount = db.prepare(
    "SELECT COUNT(*) AS count FROM challenge_bookmarks WHERE session_hash = ?",
  ).get(sessionHash).count;
  const interviewSessions = db.prepare(`
    SELECT id, status, duration_seconds AS durationSeconds,
           started_at AS startedAt, completed_at AS completedAt
    FROM mock_interview_sessions
    WHERE session_hash = ?
    ORDER BY started_at DESC
  `).all(sessionHash).map((interview) => {
    const items = db.prepare(`
      SELECT is_correct AS isCorrect, self_assessment_json AS selfAssessment,
             submitted_at AS submittedAt
      FROM mock_interview_items
      WHERE session_id = ?
      ORDER BY position
    `).all(interview.id);
    const objectiveItems = items.filter((item) => item.isCorrect !== null);
    const correct = objectiveItems.filter((item) => item.isCorrect === 1).length;
    const ratings = items.flatMap((item) => assessmentValues(item.selfAssessment));
    return {
      ...interview,
      durationMinutes: interview.durationSeconds / 60,
      questionCount: items.length,
      completedCount: items.filter((item) => item.submittedAt).length,
      objectiveScored: objectiveItems.length,
      objectiveCorrect: correct,
      objectiveAccuracy: objectiveItems.length
        ? rounded((correct / objectiveItems.length) * 100)
        : null,
      ratedOpenEndedResponses: items.filter((item) => item.selfAssessment).length,
      averageSelfRating: ratings.length
        ? rounded(ratings.reduce((sum, score) => sum + score, 0) / ratings.length)
        : null,
    };
  });

  return {
    summary: {
      attempted: attemptedIds.length,
      completed: completedIds.length,
      inProgress: inProgressIds.length,
      attempts: attempts.length,
      bookmarked: bookmarkCount,
      interviewsStarted: interviewSessions.length,
      interviewsCompleted: interviewSessions.filter((interview) =>
        interview.status === "completed",
      ).length,
    },
    byArea: [...areaCounts.values()],
    byDifficulty,
    objective: {
      scored: objectiveAttempts.length,
      correct: objectiveCorrect,
      accuracy: objectiveAttempts.length
        ? rounded((objectiveCorrect / objectiveAttempts.length) * 100)
        : null,
    },
    openEnded: {
      submitted: submitted.filter((attempt) => attempt.evaluationMode === "guided-rubric").length,
      ratedAttempts: submitted.filter((attempt) =>
        attempt.evaluationMode === "guided-rubric" && attempt.rubricValues.length,
      ).length,
      rubricRatings: rubricValues.length,
      averageSelfRating: rubricValues.length
        ? rounded(rubricValues.reduce((total, value) => total + value, 0) / rubricValues.length)
        : null,
      maximumRating: 3,
    },
    needsReview,
    learningHistory,
    interviews: interviewSessions.slice(0, 10),
    recent,
    completedIds,
    inProgressIds,
  };
}

export function buildRecommendations(db, sessionHash) {
  const { challenges, attempts } = readLearningData(db, sessionHash);
  const completed = new Set(
    attempts.filter((attempt) => attempt.status === "submitted")
      .map((attempt) => attempt.challengeId),
  );
  const active = new Set(
    attempts.filter((attempt) => attempt.status === "active")
      .map((attempt) => attempt.challengeId),
  );
  const activeAreas = new Set(attempts
    .filter((attempt) => attempt.status === "active")
    .map((attempt) => attempt.area));
  const areaSummaries = AREA_ORDER.map((area) => {
    const areaAttempts = attempts.filter((attempt) => attempt.area === area);
    const scores = summarizeScores(areaAttempts, "area");
    const latest = areaAttempts.find((attempt) => attempt.submittedAt || attempt.status === "active");
    const recentDifficulty = latest ? DIFFICULTIES.indexOf(latest.difficulty) : 0;
    return {
      area,
      areaAttempts,
      scores,
      recentDifficulty: recentDifficulty < 0 ? 0 : recentDifficulty,
      recentDifficultyName: latest?.difficulty || "beginner",
    };
  });
  const weakAreas = areaSummaries
    .filter((summary) => summary.scores.score !== null && summary.scores.score < 0.65)
    .sort((first, second) => first.scores.score - second.scores.score)
    .map((summary) => ({
      area: summary.area,
      averageScore: rounded(summary.scores.score * 100),
      scoredAttempts: summary.scores.scored,
      objectiveAccuracy: summary.scores.objectiveAccuracy,
      selfRatingAverage: summary.scores.rubricAverage,
      evidence: summary.scores.objectiveCount && summary.scores.rubricCount
        ? "objective and self-assessment"
        : summary.scores.objectiveCount
          ? "objective answers"
          : "self-assessment",
    }));
  const areaOrder = [...areaSummaries].sort((first, second) => {
    const firstScore = first.scores.score ?? 0.75;
    const secondScore = second.scores.score ?? 0.75;
    if (firstScore !== secondScore) return firstScore - secondScore;
    return AREA_ORDER.indexOf(first.area) - AREA_ORDER.indexOf(second.area);
  });
  const learningPath = [];
  const explanations = [];
  for (const summary of areaOrder) {
    if (activeAreas.has(summary.area)) continue;
    const available = challenges.filter((challenge) =>
      challenge.area === summary.area &&
      !completed.has(challenge.id) &&
      !active.has(challenge.id),
    );
    if (!available.length) continue;
    const currentIndex = summary.recentDifficulty;
    const evidenceCount = summary.scores.scored;
    let targetIndex = currentIndex;
    let direction = "continue";
    if (evidenceCount >= 2 && summary.scores.score >= 0.8) {
      targetIndex = Math.min(DIFFICULTIES.length - 1, currentIndex + 1);
      direction = "increase";
    } else if (evidenceCount >= 2 && summary.scores.score <= 0.4) {
      targetIndex = Math.max(0, currentIndex - 1);
      direction = "reinforce";
    }
    const target = DIFFICULTIES[targetIndex];
    let candidates = available.filter((challenge) => challenge.difficulty === target);
    if (!candidates.length && direction === "increase") {
      candidates = available.filter((challenge) =>
        DIFFICULTIES.indexOf(challenge.difficulty) > currentIndex,
      ).sort((first, second) =>
        DIFFICULTIES.indexOf(first.difficulty) - DIFFICULTIES.indexOf(second.difficulty),
      );
    }
    if (!candidates.length && direction === "reinforce") {
      candidates = available.filter((challenge) =>
        DIFFICULTIES.indexOf(challenge.difficulty) <= currentIndex,
      ).sort((first, second) =>
        DIFFICULTIES.indexOf(second.difficulty) - DIFFICULTIES.indexOf(first.difficulty),
      );
    }
    if (!candidates.length) continue;
    const challenge = candidates[0];
    const scoreText = summary.scores.score === null
      ? ""
      : ` Your ${summary.area.replaceAll("-", " ")} score is ${Math.round(summary.scores.score * 100)}% across ${evidenceCount} scored challenge${evidenceCount === 1 ? "" : "s"}.`;
    const reason = evidenceCount < 2
      ? `This ${challenge.difficulty} challenge gives you a baseline; one result is not enough to raise or lower difficulty.${scoreText}`
      : direction === "increase"
        ? `Your recent results are consistently strong, so this moves ${summary.area.replaceAll("-", " ")} up to ${challenge.difficulty}.${scoreText}`
        : direction === "reinforce"
          ? `Your recent results suggest practicing ${summary.area.replaceAll("-", " ")} at ${challenge.difficulty} before increasing difficulty.${scoreText}`
          : `Continue ${summary.area.replaceAll("-", " ")} at ${challenge.difficulty} while more performance evidence is collected.${scoreText}`;
    learningPath.push({
      step: learningPath.length + 1,
      challengeId: challenge.id,
      slug: challenge.slug,
      title: challenge.title,
      area: challenge.area,
      technicalDomain: challenge.technicalDomain,
      difficulty: challenge.difficulty,
      reason,
    });
    if (learningPath.length === 3) break;
  }
  if (!learningPath.length) {
    explanations.push(
      challenges.every((challenge) => completed.has(challenge.id))
        ? "You have completed every published challenge. New reviewed content is needed before another challenge can be recommended."
        : "There are no unattempted challenges at a suitable difficulty in the areas currently available.",
    );
  }
  const resumable = attempts
    .filter((attempt) => attempt.status === "active")
    .filter((attempt, index, collection) =>
      collection.findIndex((other) => other.challengeId === attempt.challengeId) === index,
    )
    .slice(0, 5)
    .map((attempt) => ({
      challengeId: attempt.challengeId,
      slug: attempt.slug,
      title: attempt.title,
      area: attempt.area,
      difficulty: attempt.difficulty,
      updatedAt: attempt.updatedAt,
    }));
  return {
    weakAreas,
    learningPath,
    explanation: explanations[0] || "Recommendations are based on submitted objective answers and saved rubric self-assessments; difficulty changes require at least two scored results in an area.",
    resumable,
  };
}
