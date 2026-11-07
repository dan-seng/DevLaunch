import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { Document } from "mongodb";
import { getDatabase } from "./connection";
import { FOUNDATION_MIGRATION, collectionNames } from "./migrations";
import { indexes } from "./models";
import { validator } from "./validators";

export async function databaseReadiness() {
  try {
    const db = await getDatabase();
    await db.command({ ping: 1 });
    const migration = await db.collection<Document>("_migrations").findOne({ _id: FOUNDATION_MIGRATION } as Document);
    if (!migration) return { ready: false, code: "database_not_migrated" };
    for (const name of collectionNames) {
      const actual = await db.collection(name).listIndexes().toArray();
      const options = await db.collection(name).options();
      if (!isDeepStrictEqual(options.validator, validator(name)) || options.validationLevel !== "strict" ||
        options.validationAction !== "error" || indexes[name].some((index) => !actual.some((item) =>
          item.name === index.name && isDeepStrictEqual(item.key, index.key) && !!item.unique === !!index.unique))) {
        return { ready: false, code: "database_not_migrated" };
      }
    }
    return { ready: true, code: "ready" };
  } catch {
    return { ready: false, code: "database_unavailable" };
  }
}
