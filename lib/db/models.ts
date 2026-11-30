import "server-only";
import { ObjectId, type IndexDescription } from "mongodb";
import { z } from "zod";

const id = z.instanceof(ObjectId);
const text = z.string().trim().min(1).max(256);
const scope = { workspaceId: id };
const repositoryScope = { ...scope, repositoryId: id };
const states = ["queued", "running", "succeeded", "partial", "failed", "cancelled"] as const;

export const schemas = {
  users: z.object({ githubUserId: z.string().regex(/^\d+$/).max(30), displayName: text,
    email: z.email().max(254).optional(), avatarUrl: z.url().max(2048).optional() }).strict(),
  workspaces: z.object({ name: text, slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80), ownerUserId: id }).strict(),
  memberships: z.object({ ...scope, userId: id, role: z.enum(["owner", "admin", "member", "viewer"]),
    status: z.enum(["active", "revoked"]) }).strict(),
  repositories: z.object({ ...scope, githubRepositoryId: z.string().regex(/^\d+$/).max(30),
    fullName: z.string().regex(/^[\w.-]+\/[\w.-]+$/).max(256), defaultBranch: text,
    visibility: z.enum(["public", "private"]) }).strict(),
  analyses: z.object({ ...repositoryScope, revision: z.string().regex(/^[a-f0-9]{40}$/),
    kind: z.enum(["repository", "architecture", "security"]), analyzerVersion: text,
    configFingerprint: z.string().regex(/^[a-f0-9]{64}$/), promptVersion: text.optional(),
    modelVersion: text.optional(), status: z.enum(states),
    artifactKeys: z.array(z.string().min(1).max(512)).max(20).default([]),
    expiresAt: z.date().optional() }).strict(),
  jobs: z.object({ ...repositoryScope, analysisId: id, kind: text, status: z.enum(states),
    attempts: z.number().int().min(0).max(100), scheduledAt: z.date(),
    cancelRequested: z.boolean() }).strict(),
  findings: z.object({ ...repositoryScope, analysisId: id, ruleId: text,
    fingerprint: z.string().regex(/^[a-f0-9]{64}$/), analyzerVersion: text, title: text,
    severity: z.enum(["info", "low", "medium", "high", "critical"]),
    status: z.enum(["open", "acknowledged", "resolved", "suppressed"]),
    path: z.string().min(1).max(1024).refine((path) => !path.startsWith("/") && !path.includes("\\") && !path.split("/").includes("..")),
    line: z.number().int().positive().optional() }).strict(),
};

export type CollectionName = keyof typeof schemas;
export type RecordInput<N extends CollectionName> = z.input<(typeof schemas)[N]>;
export type StoredRecord<N extends CollectionName> = z.output<(typeof schemas)[N]> & {
  _id: ObjectId; schemaVersion: 1; createdAt: Date; updatedAt: Date;
};

const unique = (key: IndexDescription["key"], name: string): IndexDescription => ({ key, name, unique: true });
export const indexes: Record<CollectionName, IndexDescription[]> = {
  users: [unique({ githubUserId: 1 }, "github_user")],
  workspaces: [unique({ slug: 1 }, "workspace_slug")],
  memberships: [unique({ workspaceId: 1, userId: 1 }, "workspace_member")],
  repositories: [unique({ workspaceId: 1, githubRepositoryId: 1 }, "workspace_repository")],
  analyses: [unique({ workspaceId: 1, repositoryId: 1, revision: 1, kind: 1, analyzerVersion: 1,
    configFingerprint: 1, promptVersion: 1, modelVersion: 1 }, "analysis_identity"),
    { key: { workspaceId: 1, repositoryId: 1, createdAt: -1 }, name: "analysis_history" },
    { key: { expiresAt: 1 }, name: "analysis_expiry" }],
  jobs: [{ key: { workspaceId: 1, status: 1, scheduledAt: 1 }, name: "scheduled_jobs" }],
  findings: [unique({ workspaceId: 1, analysisId: 1, ruleId: 1, fingerprint: 1 }, "finding_identity"),
    { key: { workspaceId: 1, analysisId: 1, severity: 1 }, name: "analysis_findings" }],
};

export function parseStoredRecord<N extends CollectionName>(name: N, value: unknown): StoredRecord<N> {
  return schemas[name].extend({ _id: id, schemaVersion: z.literal(1), createdAt: z.date(), updatedAt: z.date() })
    .parse(value) as unknown as StoredRecord<N>;
}
