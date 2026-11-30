import { getDatabase, closeMongoConnection } from "../lib/db/connection";
import { migrate } from "../lib/db/migrations";
import { databaseReadiness } from "../lib/db/readiness";

async function main() {
  const [command, ...flags] = process.argv.slice(2);
  if (command === "migrate" && flags.every((flag) => flag === "--apply")) {
    console.log(JSON.stringify(await migrate(await getDatabase(), flags.includes("--apply"))));
  } else if (command === "check" && flags.length === 0) {
    const result = await databaseReadiness();
    console.log(JSON.stringify(result));
    if (!result.ready) process.exitCode = 1;
  } else throw new Error("Usage: db migrate [--apply] | check");
}

main().catch(() => {
  console.error("Database command failed. Check configuration, database availability, and record validity.");
  process.exitCode = 1;
}).finally(closeMongoConnection);
