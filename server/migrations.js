export const migrations = [
  {
    version: 1,
    name: "technical_challenge_engine",
    up(db) {
      db.exec(`
        CREATE TABLE challenges (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          area TEXT NOT NULL CHECK (area IN ('logical-thinking', 'creative-thinking', 'problem-solving')),
          subcategory TEXT NOT NULL,
          difficulty TEXT NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced', 'expert')),
          challenge_type TEXT NOT NULL,
          technical_domain TEXT NOT NULL,
          description TEXT NOT NULL,
          problem_statement TEXT NOT NULL,
          constraints_json TEXT NOT NULL,
          input_output_spec TEXT NOT NULL,
          evaluation_mode TEXT NOT NULL CHECK (evaluation_mode IN ('multiple-choice', 'guided-rubric')),
          expected_answer TEXT,
          explanation TEXT NOT NULL,
          reasoning_steps_json TEXT NOT NULL,
          time_complexity TEXT NOT NULL,
          space_complexity TEXT NOT NULL,
          source_classification TEXT NOT NULL CHECK (source_classification IN ('original-logix', 'research-inspired', 'verified-report')),
          company_attribution TEXT,
          source_url TEXT,
          content_version INTEGER NOT NULL CHECK (content_version > 0),
          status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX challenges_area_difficulty_idx ON challenges(area, difficulty, status);
        CREATE INDEX challenges_domain_idx ON challenges(technical_domain, status);

        CREATE TABLE challenge_hints (
          challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
          hint_order INTEGER NOT NULL CHECK (hint_order > 0),
          hint TEXT NOT NULL,
          PRIMARY KEY (challenge_id, hint_order)
        );
        CREATE TABLE challenge_options (
          challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
          option_order INTEGER NOT NULL CHECK (option_order > 0),
          option_text TEXT NOT NULL,
          is_correct INTEGER NOT NULL CHECK (is_correct IN (0, 1)),
          PRIMARY KEY (challenge_id, option_order),
          UNIQUE (challenge_id, option_text)
        );
        CREATE UNIQUE INDEX challenge_one_correct_option_idx
          ON challenge_options(challenge_id) WHERE is_correct = 1;
        CREATE TABLE challenge_alternatives (
          challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
          alternative_order INTEGER NOT NULL CHECK (alternative_order > 0),
          title TEXT NOT NULL,
          description TEXT NOT NULL,
          tradeoffs TEXT NOT NULL,
          PRIMARY KEY (challenge_id, alternative_order)
        );
        CREATE TABLE challenge_mistakes (
          challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
          mistake_order INTEGER NOT NULL CHECK (mistake_order > 0),
          description TEXT NOT NULL,
          PRIMARY KEY (challenge_id, mistake_order)
        );
        CREATE TABLE challenge_objectives (
          challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
          objective_order INTEGER NOT NULL CHECK (objective_order > 0),
          objective TEXT NOT NULL,
          PRIMARY KEY (challenge_id, objective_order)
        );

        CREATE TABLE challenge_attempts (
          id TEXT PRIMARY KEY,
          challenge_id TEXT NOT NULL REFERENCES challenges(id),
          session_hash TEXT NOT NULL,
          content_version INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'submitted')),
          draft_reasoning TEXT NOT NULL DEFAULT '',
          draft_solution TEXT NOT NULL DEFAULT '',
          draft_alternatives TEXT NOT NULL DEFAULT '',
          selected_option TEXT,
          hints_revealed INTEGER NOT NULL DEFAULT 0 CHECK (hints_revealed >= 0),
          self_assessment_json TEXT,
          started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          submitted_at TEXT
        );
        CREATE INDEX challenge_attempts_session_idx
          ON challenge_attempts(session_hash, started_at DESC);
        CREATE INDEX challenge_attempts_progress_idx
          ON challenge_attempts(session_hash, challenge_id, status);
        CREATE TABLE challenge_bookmarks (
          session_hash TEXT NOT NULL,
          challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (session_hash, challenge_id)
        );
      `);
    },
  },
  {
    version: 2,
    name: "adaptive_learning_interviews_and_content_workflow",
    up(db) {
      db.exec(`
        ALTER TABLE challenges ADD COLUMN review_status TEXT NOT NULL DEFAULT 'approved'
          CHECK (review_status IN ('pending', 'approved', 'needs_revision'));
        ALTER TABLE challenges ADD COLUMN interview_follow_up TEXT NOT NULL DEFAULT '';
        ALTER TABLE challenges ADD COLUMN interview_constraint TEXT NOT NULL DEFAULT '';

        CREATE TABLE challenge_content_revisions (
          challenge_id TEXT NOT NULL REFERENCES challenges(id),
          content_version INTEGER NOT NULL CHECK (content_version > 0),
          content_json TEXT NOT NULL,
          review_status TEXT NOT NULL CHECK (review_status IN ('pending', 'approved', 'needs_revision')),
          review_note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          reviewed_at TEXT,
          PRIMARY KEY (challenge_id, content_version)
        );

        CREATE TABLE mock_interview_sessions (
          id TEXT PRIMARY KEY,
          session_hash TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active'
            CHECK (status IN ('active', 'completed', 'expired')),
          duration_seconds INTEGER NOT NULL CHECK (duration_seconds BETWEEN 300 AND 3600),
          started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          deadline_at TEXT NOT NULL,
          completed_at TEXT
        );
        CREATE INDEX mock_interview_sessions_session_idx
          ON mock_interview_sessions(session_hash, started_at DESC);
        CREATE TABLE mock_interview_items (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL REFERENCES mock_interview_sessions(id) ON DELETE CASCADE,
          challenge_id TEXT NOT NULL REFERENCES challenges(id),
          content_version INTEGER NOT NULL,
          position INTEGER NOT NULL CHECK (position > 0),
          follow_up_question TEXT NOT NULL,
          unexpected_constraint TEXT NOT NULL,
          reasoning TEXT NOT NULL DEFAULT '',
          solution TEXT NOT NULL DEFAULT '',
          alternatives TEXT NOT NULL DEFAULT '',
          selected_option TEXT,
          follow_up_response TEXT NOT NULL DEFAULT '',
          self_assessment_json TEXT,
          is_correct INTEGER CHECK (is_correct IN (0, 1)),
          submitted_at TEXT,
          UNIQUE (session_id, position),
          UNIQUE (session_id, challenge_id)
        );
        CREATE INDEX mock_interview_items_session_idx
          ON mock_interview_items(session_id, position);

        CREATE VIRTUAL TABLE challenges_fts USING fts5(
          title, description, problem_statement, technical_domain, subcategory,
          content='challenges', content_rowid='rowid'
        );
        CREATE TRIGGER challenges_fts_insert AFTER INSERT ON challenges BEGIN
          INSERT INTO challenges_fts(rowid, title, description, problem_statement, technical_domain, subcategory)
          VALUES (new.rowid, new.title, new.description, new.problem_statement, new.technical_domain, new.subcategory);
        END;
        CREATE TRIGGER challenges_fts_delete AFTER DELETE ON challenges BEGIN
          INSERT INTO challenges_fts(challenges_fts, rowid, title, description, problem_statement, technical_domain, subcategory)
          VALUES ('delete', old.rowid, old.title, old.description, old.problem_statement, old.technical_domain, old.subcategory);
        END;
        CREATE TRIGGER challenges_fts_update AFTER UPDATE OF
          title, description, problem_statement, technical_domain, subcategory ON challenges BEGIN
          INSERT INTO challenges_fts(challenges_fts, rowid, title, description, problem_statement, technical_domain, subcategory)
          VALUES ('delete', old.rowid, old.title, old.description, old.problem_statement, old.technical_domain, old.subcategory);
          INSERT INTO challenges_fts(rowid, title, description, problem_statement, technical_domain, subcategory)
          VALUES (new.rowid, new.title, new.description, new.problem_statement, new.technical_domain, new.subcategory);
        END;
        INSERT INTO challenges_fts(challenges_fts) VALUES ('rebuild');
      `);
    },
  },
];

export function runMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const applied = new Set(
    db.prepare("SELECT version FROM schema_migrations").all().map(({ version }) => version),
  );
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    const apply = db.transaction(() => {
      migration.up(db);
      db.prepare("INSERT INTO schema_migrations (version, name) VALUES (?, ?)").run(
        migration.version,
        migration.name,
      );
    });
    apply();
  }
}
