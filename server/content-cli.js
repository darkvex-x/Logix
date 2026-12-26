import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getChallengeContent,
  importChallengeCatalog,
  readChallengeCatalog,
  reviewChallengeRevision,
  stageChallengeRevision,
  publishChallengeRevision,
} from "./challenge-content.js";
import { createDatabase, defaultDatabasePath } from "./db.js";

const usage = `LOGIX challenge content workflow

  npm run content:validate -- <catalog.json>
  npm run content:export -- <challenge-id> [output.json]
  npm run content:stage -- <catalog.json>
  npm run content:queue
  npm run content:review -- <challenge-id> <version> approve|needs_revision [note]
  npm run content:publish -- <challenge-id> <version>

Stage creates new challenges as drafts and revisions as pending review.
Publishing requires an explicit approval decision.`;

function parseVersion(value) {
  const version = Number(value);
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new Error("Version must be a positive integer.");
  }
  return version;
}

function requireArgs(args, count, command) {
  if (args.length < count) {
    throw new Error(`Missing arguments for ${command}.\n\n${usage}`);
  }
}

export function runContentCommand(args, { databasePath = defaultDatabasePath() } = {}) {
  const [command, ...parameters] = args;
  if (!command || command === "help" || command === "--help") {
    console.log(usage);
    return;
  }
  if (command === "validate") {
    requireArgs(parameters, 1, command);
    const catalog = readChallengeCatalog(path.resolve(parameters[0]));
    console.log(`Validated ${catalog.length} challenge(s).`);
    return;
  }

  const db = createDatabase(databasePath);
  try {
    if (command === "export") {
      requireArgs(parameters, 1, command);
      const content = getChallengeContent(db, parameters[0]);
      if (!content) throw new Error(`Challenge ${parameters[0]} was not found.`);
      const json = `${JSON.stringify(content, null, 2)}\n`;
      if (parameters[1]) {
        const outputPath = path.resolve(parameters[1]);
        writeFileSync(outputPath, json, { encoding: "utf8", flag: "wx" });
        console.log(`Exported ${content.id} v${content.version} to ${outputPath}.`);
      } else {
        console.log(json);
      }
      return;
    }
    if (command === "stage") {
      requireArgs(parameters, 1, command);
      const catalog = readChallengeCatalog(path.resolve(parameters[0]));
      const stageAll = db.transaction(() => {
        const newChallenges = [];
        let revised = 0;
        for (const challenge of catalog) {
          const existing = db.prepare(
            "SELECT id, slug FROM challenges WHERE id = ? OR slug = ?",
          ).get(challenge.id, challenge.slug);
          if (existing) {
            stageChallengeRevision(db, challenge);
            revised += 1;
          } else {
            newChallenges.push(challenge);
          }
        }
        if (newChallenges.length) {
          importChallengeCatalog(db, newChallenges, {
            status: "draft",
            reviewStatus: "pending",
          });
        }
        return { created: newChallenges.length, revised };
      });
      const result = stageAll();
      console.log(
        `Staged ${result.created} new draft(s) and ${result.revised} revision(s) for review.`,
      );
      return;
    }
    if (command === "queue") {
      const revisions = db.prepare(`
        SELECT r.challenge_id AS id, r.content_json AS contentJson,
               r.content_version AS version, r.review_status AS status,
               r.review_note AS note, r.created_at AS createdAt
        FROM challenge_content_revisions r
        WHERE r.review_status IN ('pending', 'needs_revision')
        ORDER BY r.created_at, r.challenge_id
      `).all().map(({ contentJson, ...revision }) => ({
        ...revision,
        title: JSON.parse(contentJson).title,
      }));
      console.log(JSON.stringify(revisions, null, 2));
      return;
    }
    if (command === "review") {
      requireArgs(parameters, 3, command);
      const [id, rawVersion, rawDecision, ...noteParts] = parameters;
      const decision = rawDecision === "approve" ? "approved" : rawDecision;
      reviewChallengeRevision(db, id, parseVersion(rawVersion), decision, noteParts.join(" "));
      console.log(`Marked ${id} v${rawVersion} as ${decision}.`);
      return;
    }
    if (command === "publish") {
      requireArgs(parameters, 2, command);
      const [id, rawVersion] = parameters;
      publishChallengeRevision(db, id, parseVersion(rawVersion));
      console.log(`Published ${id} v${rawVersion}.`);
      return;
    }
    throw new Error(`Unknown content command: ${command}.\n\n${usage}`);
  } finally {
    db.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    runContentCommand(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
