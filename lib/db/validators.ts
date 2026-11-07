import "server-only";
import type { Document } from "mongodb";
import type { CollectionName } from "./models";

const string = { bsonType: "string", minLength: 1, maxLength: 256 };
const objectId = { bsonType: "objectId" };
const date = { bsonType: "date" };
const scoped = { workspaceId: objectId };
const repositoryScoped = { ...scoped, repositoryId: objectId };
const status = { enum: ["queued", "running", "succeeded", "partial", "failed", "cancelled"] };
const hash = { bsonType: "string", pattern: "^[a-f0-9]{64}$" };
const fields: Record<CollectionName, Record<string, Document>> = {
  users: { githubUserId: { bsonType: "string", pattern: "^[0-9]+$", maxLength: 30 }, displayName: string, email: { bsonType: "string", minLength: 1, maxLength: 254 }, avatarUrl: { bsonType: "string", minLength: 1, maxLength: 2048 } },
  workspaces: { name: string, slug: { bsonType: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*$", maxLength: 80 }, ownerUserId: objectId },
  memberships: { ...scoped, userId: objectId, role: { enum: ["owner", "admin", "member", "viewer"] }, status: { enum: ["active", "revoked"] } },
  repositories: { ...scoped, githubRepositoryId: { bsonType: "string", pattern: "^[0-9]+$", maxLength: 30 }, fullName: { bsonType: "string", pattern: "^[\\w.-]+/[\\w.-]+$", maxLength: 256 }, defaultBranch: string, visibility: { enum: ["public", "private"] } },
  analyses: { ...repositoryScoped, revision: { bsonType: "string", pattern: "^[a-f0-9]{40}$" }, kind: { enum: ["repository", "architecture", "security"] }, analyzerVersion: string, configFingerprint: hash, promptVersion: string, modelVersion: string, status,
    artifactKeys: { bsonType: "array", maxItems: 20, items: { bsonType: "string", minLength: 1, maxLength: 512 } }, expiresAt: date },
  jobs: { ...repositoryScoped, analysisId: objectId, kind: string, status,
    attempts: { bsonType: ["int", "long", "double"], minimum: 0, maximum: 100, multipleOf: 1 }, scheduledAt: date, cancelRequested: { bsonType: "bool" } },
  findings: { ...repositoryScoped, analysisId: objectId, ruleId: string, fingerprint: hash, analyzerVersion: string, title: string,
    severity: { enum: ["info", "low", "medium", "high", "critical"] }, status: { enum: ["open", "acknowledged", "resolved", "suppressed"] },
    path: { bsonType: "string", minLength: 1, maxLength: 1024, pattern: "^(?!/)(?!.*\\\\)(?!.*(^|/)\\.\\.(/|$)).+$" },
    line: { bsonType: ["int", "long", "double"], minimum: 1, multipleOf: 1 } },
};
const optional: Partial<Record<CollectionName, string[]>> = {
  users: ["email", "avatarUrl"], analyses: ["promptVersion", "modelVersion", "expiresAt"], findings: ["line"],
};

export function validator(name: CollectionName) {
  const properties = { ...fields[name], _id: objectId, schemaVersion: { enum: [1] }, createdAt: date, updatedAt: date };
  return { $jsonSchema: { bsonType: "object", additionalProperties: false, properties,
    required: Object.keys(properties).filter((field) => !optional[name]?.includes(field)) } };
}
