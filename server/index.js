import { createApp } from "./app.js";
import { createDatabase, defaultDatabasePath } from "./db.js";

const db = createDatabase(defaultDatabasePath());
const app = createApp(db, { serveClient: true });
const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`LOGIX server listening on http://localhost:${port}`);
});
