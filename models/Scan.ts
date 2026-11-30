import "server-only";
import { Schema, model, models, type HydratedDocument, type Model, type Types } from "mongoose";

export interface ScanAttrs {
  userId: Types.ObjectId;
  repoOwner: string;
  repoName: string;
  score: number;
  summary: string;
  improvements?: unknown;
  metrics?: unknown;
  createdAt?: Date;
  updatedAt?: Date;
}

export type ScanDocument = HydratedDocument<ScanAttrs> & {
  createdAt: Date;
  updatedAt: Date;
};

const ScanSchema = new Schema<ScanAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    repoOwner: { type: String, required: true },
    repoName: { type: String, required: true },
    score: { type: Number, required: true },
    summary: { type: String, required: true },
    improvements: { type: Schema.Types.Mixed },
    metrics: { type: Schema.Types.Mixed },
  },
  { timestamps: true, collection: "neptune_scans" }
);

ScanSchema.index({ userId: 1, createdAt: -1 });
ScanSchema.index({ repoOwner: 1, repoName: 1, createdAt: -1 });

export const Scan: Model<ScanAttrs> =
  (models.Scan as Model<ScanAttrs> | undefined) ?? model<ScanAttrs>("Scan", ScanSchema);

