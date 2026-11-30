import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { ObjectId } from "mongodb";
import { closeMongoConnection, getDatabase, getMongoClient, databaseSettings } from "../../lib/db/connection";
import { migrate, collectionNames } from "../../lib/db/migrations";
import { databaseReadiness } from "../../lib/db/readiness";
import { users, repositories, repository } from "../../lib/db/repositories";
import { schemas } from "../../lib/db/models";
import mongoose from "mongoose";
import { saveUserScan, scanToAnalysisResult } from "../../lib/scan-persistence";
import { connectDB } from "../../lib/mongodb";
import { User } from "../../models/User";
import { Scan } from "../../models/Scan";
import { Post } from "../../models/Post";
import { publishPost } from "../../lib/publish-post";

test("MongoDB foundation: real isolated database", async (t) => {
  const uri = process.env.MONGODB_TEST_URI;
  assert.ok(uri, "Set MONGODB_TEST_URI to an explicitly approved local test server");
  assert.match(uri, /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\//, "Tests only accept a loopback MongoDB URI");
  const name = `reporbit_test_${randomUUID().replaceAll("-", "")}`;
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DATABASE = name;
  const db = await getDatabase();
  try {
    await t.test("configuration rejects invalid names without leaking secrets", () => {
      process.env.MONGODB_DATABASE = "admin";
      assert.throws(databaseSettings, /^Error: MongoDB configuration is missing or invalid$/);
      process.env.MONGODB_DATABASE = name;
    });
    await t.test("concurrent calls reuse the same client", async () => {
      const clients = await Promise.all(Array.from({ length: 10 }, () => getMongoClient()));
      assert.ok(clients.every((client) => client === clients[0]));
    });
    await t.test("dry run is read-only and readiness requires migration", async () => {
      assert.equal((await databaseReadiness()).code, "database_not_migrated");
      await migrate(db);
      assert.equal((await db.listCollections().toArray()).length, 0);
      await migrate(db, true);
      assert.equal((await databaseReadiness()).ready, true);
    });
    const workspaceId = new ObjectId();
    await t.test("a fresh scan is saved to its owner's history before AI summary generation", async (scanTest) => {
      try {
        await connectDB();
        const user = await User.create({ githubId: "123", username: "fixture" });
        const id = await saveUserScan(user.id, {
          analysisId: "test-analysis", projectName: "fixture", summary: "", readme: "",
          frameworks: { frontend: null, backend: null, database: null, authentication: null, deployment: null },
          languages: [], languageDistribution: [], statistics: { files: 1, folders: 0, linesOfCode: 1, totalSize: 12 },
          structure: [], insights: { health: 50, maintainability: 50, documentation: 50, architecture: 50 },
          dependencies: [], entryPoints: [], repoPath: "/fixture",
        }, "https://github.com/example/fixture");
        assert.ok(id);
        const stored = await Scan.findOne({ _id: id, userId: user._id }).lean().orFail();
        assert.equal(scanToAnalysisResult(stored).analysisId, "test-analysis");
        assert.equal(stored.summary, "");
        await scanTest.test("posts persist with the authenticated author and only owned attachments", async () => {
          const published = await publishPost(user.id, { text: "  First scan  ", scanId: id });
          assert.equal(published.status, 201);
          const post = await Post.findById(published.id).lean().orFail();
          assert.equal(post.userId.toString(), user.id);
          assert.equal(post.text, "First scan");
          assert.equal(post.scanId?.toString(), id);
          assert.equal((await publishPost(user.id, { text: "Text only" })).status, 201);
          assert.equal((await publishPost(user.id, { scanId: id })).status, 201);
          assert.equal((await publishPost(user.id, { text: " " })).status, 400);
          assert.equal((await publishPost(user.id, { text: "Forged", userId: new ObjectId() })).status, 400);
          assert.equal((await publishPost(new ObjectId().toString(), { scanId: id })).status, 404);
          assert.equal(await Post.countDocuments(), 3);
        });
      } finally { await mongoose.disconnect(); }
    });
    const repositoryId = new ObjectId();
    const analysisId = new ObjectId();
    const fixtures = {
      users: { githubUserId: "123", displayName: "Fixture" },
      workspaces: { name: "Fixture", slug: "fixture", ownerUserId: new ObjectId() },
      memberships: { workspaceId, userId: new ObjectId(), role: "owner", status: "active" },
      repositories: { workspaceId, githubRepositoryId: "123", fullName: "octocat/Hello-World", defaultBranch: "main", visibility: "public" },
      analyses: { workspaceId, repositoryId, revision: "a".repeat(40), kind: "repository", analyzerVersion: "1", configFingerprint: "b".repeat(64), status: "queued" },
      jobs: { workspaceId, repositoryId, analysisId, kind: "analysis", status: "queued", attempts: 0, scheduledAt: new Date(), cancelRequested: false },
      findings: { workspaceId, repositoryId, analysisId, ruleId: "fixture", fingerprint: "c".repeat(64), analyzerVersion: "1", title: "Fixture finding", severity: "info", status: "open", path: "src/index.ts", line: 1 },
    };
    await t.test("all seven validated record types persist under Mongo validators", async () => {
      for (const collection of collectionNames) {
        const input = schemas[collection].parse(fixtures[collection]);
        await repository(collection).create(input);
        await assert.rejects(db.collection(collection).insertOne({ invalid: true }), (error: unknown) => (error as { code: number }).code === 121);
      }
    });
    await t.test("invalid inputs and duplicates are rejected", async () => {
      await assert.rejects(users.create({ githubUserId: "invalid", displayName: "" }));
      await assert.rejects(users.create(fixtures.users), (error: unknown) => (error as { code: number }).code === 11000);
      const results = await Promise.allSettled([users.create({ githubUserId: "456", displayName: "Race" }), users.create({ githubUserId: "456", displayName: "Race" })]);
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    });
    await t.test("workspace scoped lookups cannot cross tenants", async () => {
      const record = await repositories.create({ ...fixtures.repositories, githubRepositoryId: "789", visibility: "public" });
      assert.ok(await repositories.findById(record._id, workspaceId));
      assert.equal(await repositories.findById(record._id, new ObjectId()), null);
    });
    await t.test("migration reruns preserve records and timestamps", async () => {
      const before = await db.collection("users").findOne({ githubUserId: "123" });
      await migrate(db, true);
      assert.deepEqual(await db.collection("users").findOne({ githubUserId: "123" }), before);
      assert.equal(await db.collection("_migrations").countDocuments(), 1);
    });
    await t.test("readiness detects validator drift and migration repairs it", async () => {
      await db.command({ collMod: "users", validationAction: "warn" });
      assert.equal((await databaseReadiness()).code, "database_not_migrated");
      await migrate(db, true);
      assert.equal((await databaseReadiness()).ready, true);
    });
    await t.test("persisted fixture survives fresh application processes", async () => {
      const script = `const {getDatabase,closeMongoConnection}=require(${JSON.stringify(require.resolve("../../lib/db/connection"))});getDatabase().then(db=>db.collection('users').findOne({githubUserId:'123'})).then(r=>{if(!r)process.exitCode=1;else console.log(r.displayName)}).finally(closeMongoConnection);`;
      for (let attempt = 0; attempt < 2; attempt++) {
        const result = spawnSync(process.execPath, ["--conditions=react-server", "-e", script], { env: process.env, encoding: "utf8" });
        assert.equal(result.status, 0, result.stderr);
        assert.equal(result.stdout.trim(), "Fixture");
      }
    });
    await t.test("isolated database backfill and invalid-data preflight", async () => {
      const isolated = (await getMongoClient()).db(`${name}_legacy`);
      try {
        await isolated.collection("users").insertOne({ githubUserId: "9", displayName: "Legacy" });
        await isolated.collection("analyses").insertOne(fixtures.analyses);
        await migrate(isolated, true);
        assert.equal((await isolated.collection("users").findOne({ githubUserId: "9" }))?.schemaVersion, 1);
        assert.deepEqual((await isolated.collection("analyses").findOne())?.artifactKeys, []);
        assert.equal(await db.collection("users").countDocuments({ githubUserId: "9" }), 0);
        await isolated.collection("users").insertOne({ githubUserId: "broken" }, { bypassDocumentValidation: true });
        await assert.rejects(migrate(isolated, true));
        assert.equal((await isolated.collection("users").findOne({ githubUserId: "broken" }))?.schemaVersion, undefined);
      } finally { await isolated.dropDatabase(); }
    });
    await t.test("duplicate legacy records are refused before backfill writes", async () => {
      const isolated = (await getMongoClient()).db(`${name}_duplicates`);
      try {
        await isolated.collection("users").insertMany([
          { githubUserId: "1", displayName: "First" }, { githubUserId: "1", displayName: "Second" },
        ]);
        await assert.rejects(migrate(isolated, true), /Duplicate records/);
        assert.equal(await isolated.collection("users").countDocuments({ schemaVersion: { $exists: true } }), 0);
        assert.equal(await isolated.collection("_migrations").countDocuments(), 0);
      } finally { await isolated.dropDatabase(); }
    });
    await t.test("outages fail safely and failed clients are retried", async () => {
      await closeMongoConnection();
      process.env.MONGODB_URI = "mongodb://127.0.0.1:1/?directConnection=true";
      assert.deepEqual(await databaseReadiness(), { ready: false, code: "database_unavailable" });
      await assert.rejects(getMongoClient(), /^Error: MongoDB is unavailable$/);
      process.env.MONGODB_URI = uri;
      assert.equal((await databaseReadiness()).ready, true);
    });
  } finally {
    await closeMongoConnection();
    process.env.MONGODB_URI = uri;
    process.env.MONGODB_DATABASE = name;
    // Only this randomly named test database is ever dropped.
    assert.match(name, /^reporbit_test_[a-f0-9]{32}$/);
    await (await getDatabase()).dropDatabase();
    await closeMongoConnection();
  }
});
