import "server-only";
import { MongoClient } from "mongodb";
import { z } from "zod";

const settings = z.object({
  MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\//),
  MONGODB_DATABASE: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,62}$/)
    .refine((name) => !["admin", "local", "config"].includes(name)),
});

export function databaseSettings() {
  const result = settings.safeParse(process.env);
  if (!result.success) throw new Error("MongoDB configuration is missing or invalid");
  return result.data;
}

type Connection = { uri: string; promise: Promise<MongoClient> };
const state = globalThis as typeof globalThis & { devlaunchMongo?: Connection };

export function getMongoClient(): Promise<MongoClient> {
  const { MONGODB_URI: uri } = databaseSettings();
  if (state.devlaunchMongo) {
    if (state.devlaunchMongo.uri !== uri) throw new Error("Close MongoDB before changing its configuration");
    return state.devlaunchMongo.promise;
  }
  const client = new MongoClient(uri, {
    maxPoolSize: 10, serverSelectionTimeoutMS: 2000, connectTimeoutMS: 2000,
    socketTimeoutMS: 5000, waitQueueTimeoutMS: 2000,
  });
  const entry: Connection = { uri, promise: client.connect().catch(async () => {
    if (state.devlaunchMongo === entry) delete state.devlaunchMongo;
    await client.close().catch(() => undefined);
    throw new Error("MongoDB is unavailable");
  }) };
  state.devlaunchMongo = entry;
  return entry.promise;
}

export async function getDatabase() {
  const { MONGODB_DATABASE } = databaseSettings();
  return (await getMongoClient()).db(MONGODB_DATABASE);
}

export async function closeMongoConnection() {
  const entry = state.devlaunchMongo;
  delete state.devlaunchMongo;
  if (entry) await entry.promise.then((client) => client.close()).catch(() => undefined);
}
