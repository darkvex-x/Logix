import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const seedQuestions = JSON.parse(
  readFileSync(new URL("./questions.json", import.meta.url), "utf8"),
);

export function createDatabase(filename) {
  const db = new Database(filename);
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_answer TEXT NOT NULL,
      explanation TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      category TEXT NOT NULL,
      points INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      finished_at TEXT,
      time_taken INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS quiz_questions (
      quiz_id TEXT NOT NULL REFERENCES quiz_attempts(id),
      question_id INTEGER NOT NULL REFERENCES questions(id),
      position INTEGER NOT NULL,
      PRIMARY KEY (quiz_id, question_id)
    );
    CREATE TABLE IF NOT EXISTS submissions (
      quiz_id TEXT NOT NULL,
      question_id INTEGER NOT NULL,
      selected_option TEXT,
      is_correct INTEGER,
      PRIMARY KEY (quiz_id, question_id),
      FOREIGN KEY (quiz_id, question_id)
        REFERENCES quiz_questions(quiz_id, question_id)
    );
  `);
  const attemptColumns = db.prepare("PRAGMA table_info(quiz_attempts)").all();
  if (!attemptColumns.some((column) => column.name === "time_taken")) {
    db.exec("ALTER TABLE quiz_attempts ADD COLUMN time_taken INTEGER NOT NULL DEFAULT 0");
  }

  const count = db.prepare("SELECT COUNT(*) AS count FROM questions").get();
  if (count.count === 0) {
    const insert = db.prepare(`
      INSERT INTO questions
        (id, question, options_json, correct_answer, explanation, difficulty, category, points)
      VALUES
        (@id, @question, @options_json, @correct_answer, @explanation, @difficulty, @category, @points)
    `);
    const seed = db.transaction((questions) => {
      for (const item of questions) {
        insert.run({
          ...item,
          options_json: JSON.stringify(item.options),
          correct_answer: item.correctAnswer,
        });
      }
    });
    seed(seedQuestions);
  }

  return db;
}

export function defaultDatabasePath() {
  return fileURLToPath(new URL("./logix.sqlite", import.meta.url));
}
