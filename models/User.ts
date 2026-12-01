import "server-only";
import { Schema, deleteModel, model, models, type HydratedDocument, type Model } from "mongoose";

export interface UserAttrs {
  githubId: string;
  username: string;
  name?: string;
  avatarUrl?: string;
  profileUrl?: string;
  bio?: string;
  bioCustomized?: boolean;
  streakCount?: number;
  bestStreak?: number;
  totalCommits?: number;
  totalPRs?: number;
  totalDeployments?: number;
  totalRepos?: number;
  totalStars?: number;
  totalForks?: number;
  languageCount?: number;
  topLanguages?: string[];
  githubJoinedAt?: Date;
  lastActiveDate?: Date;
  githubStreakSyncedAt?: Date;
  githubWeekActivity?: boolean[];
  points?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export type UserDocument = HydratedDocument<UserAttrs> & {
  createdAt: Date;
  updatedAt: Date;
};

const UserSchema = new Schema<UserAttrs>(
  {
    githubId: { type: String, required: true, unique: true },
    username: { type: String, required: true, unique: true },
    name: { type: String, trim: true, maxlength: 80 },
    avatarUrl: { type: String },
    profileUrl: { type: String },
    bio: { type: String, trim: true, maxlength: 280 },
    bioCustomized: { type: Boolean, default: false },
    streakCount: { type: Number, default: 0 },
    bestStreak: { type: Number, default: 0 },
    totalCommits: { type: Number, default: 0 },
    totalPRs: { type: Number, default: 0 },
    totalDeployments: { type: Number, default: 0 },
    totalRepos: { type: Number, default: 0 },
    totalStars: { type: Number, default: 0 },
    totalForks: { type: Number, default: 0 },
    languageCount: { type: Number, default: 0 },
    topLanguages: { type: [String], default: undefined },
    githubJoinedAt: { type: Date },
    lastActiveDate: { type: Date },
    githubStreakSyncedAt: { type: Date },
    githubWeekActivity: { type: [Boolean], default: undefined },
    points: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "neptune_users" }
);

if (
  models.User &&
  (models.User.collection.name !== "neptune_users" || !models.User.schema.path("topLanguages"))
) {
  deleteModel("User");
}

export const User: Model<UserAttrs> =
  (models.User as Model<UserAttrs> | undefined) ?? model<UserAttrs>("User", UserSchema);
