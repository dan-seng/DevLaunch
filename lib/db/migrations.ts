import "server-only";
import { ObjectId, type Db, type Document } from "mongodb";
import { indexes, parseStoredRecord, type CollectionName } from "./models";
import { validator } from "./validators";

export const FOUNDATION_MIGRATION = "001_foundation";
export const collectionNames = Object.keys(indexes) as CollectionName[];

// Backfill metadata only; business data must already match the target schema.
function backfilled(name: CollectionName, document: Document) {
  if (!(document._id instanceof ObjectId)) throw new Error(`Invalid ID in ${name}`);
  const createdAt = document.createdAt ?? document._id.getTimestamp();
  return parseStoredRecord(name, { ...document, schemaVersion: document.schemaVersion ?? 1,
    createdAt, updatedAt: document.updatedAt ?? createdAt });
}

export async function migrate(db: Db, apply = false) {
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((item) => item.name));
  // Complete the validation pass before changing any collection.
  for (const name of collectionNames) {
    if (existing.has(name)) {
      for await (const document of db.collection(name).find()) backfilled(name, document);
      for (const index of indexes[name].filter((item) => item.unique)) {
        const group = Object.fromEntries(Object.keys(index.key).map((key) => [key, `$${key}`]));
        const duplicate = await db.collection(name).aggregate([
          { $group: { _id: group, count: { $sum: 1 } } }, { $match: { count: { $gt: 1 } } }, { $limit: 1 },
        ]).hasNext();
        if (duplicate) throw new Error(`Duplicate records in ${name}; migration refused`);
      }
    }
  }
  if (!apply) return { applied: false, migration: FOUNDATION_MIGRATION, collections: collectionNames };
  for (const name of collectionNames) {
    if (!existing.has(name)) await db.createCollection(name);
    for await (const document of db.collection(name).find()) {
      const record = backfilled(name, document);
      await db.collection(name).updateOne({ _id: document._id }, { $set: {
        schemaVersion: record.schemaVersion, createdAt: record.createdAt, updatedAt: record.updatedAt,
        ...(name === "analyses" && !("artifactKeys" in document) ? { artifactKeys: [] } : {}),
      } });
    }
    await db.collection(name).createIndexes(indexes[name]);
    await db.command({ collMod: name, validator: validator(name), validationLevel: "strict", validationAction: "error" });
  }
  await db.collection("_migrations").updateOne({ _id: FOUNDATION_MIGRATION } as Document,
    { $setOnInsert: { appliedAt: new Date() } }, { upsert: true });
  return { applied: true, migration: FOUNDATION_MIGRATION, collections: collectionNames };
}
