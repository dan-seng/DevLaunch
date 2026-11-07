import "server-only";
import { ObjectId, type Document } from "mongodb";
import { getDatabase } from "./connection";
import { schemas, parseStoredRecord, type CollectionName, type RecordInput, type StoredRecord } from "./models";

export function repository<N extends CollectionName>(name: N) {
  return {
    async create(input: RecordInput<N>): Promise<StoredRecord<N>> {
      const now = new Date();
      const record = { ...schemas[name].parse(input), _id: new ObjectId(), schemaVersion: 1,
        createdAt: now, updatedAt: now };
      await (await getDatabase()).collection(name).insertOne(record);
      return parseStoredRecord(name, record);
    },
    async findById(id: ObjectId, ...scope: N extends "users" | "workspaces" ? [] : [workspaceId: ObjectId]) {
      if (!(id instanceof ObjectId)) throw new Error("Invalid record ID");
      const filter: Document = { _id: id };
      if (name !== "users" && name !== "workspaces") {
        if (!(scope[0] instanceof ObjectId)) throw new Error("Workspace scope is required");
        filter.workspaceId = scope[0];
      }
      const record = await (await getDatabase()).collection(name).findOne(filter);
      return record ? parseStoredRecord(name, record) : null;
    },
  };
}

export const users = repository("users");
export const workspaces = repository("workspaces");
export const memberships = repository("memberships");
export const repositories = repository("repositories");
export const analyses = repository("analyses");
export const jobs = repository("jobs");
export const findings = repository("findings");
