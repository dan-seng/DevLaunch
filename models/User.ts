import "server-only";
import { Schema, model, models, type HydratedDocument, type Model } from "mongoose";

export interface UserAttrs {
  githubId: string;
  username: string;
  avatarUrl?: string;
  streakCount?: number;
  bestStreak?: number;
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
    avatarUrl: { type: String },
    streakCount: { type: Number, default: 0 },
    bestStreak: { type: Number, default: 0 },
    lastActiveDate: { type: Date },
    githubStreakSyncedAt: { type: Date },
    githubWeekActivity: { type: [Boolean], default: undefined },
    points: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "neptune_users" }
);

export const User: Model<UserAttrs> =
  (models.User as Model<UserAttrs> | undefined) ?? model<UserAttrs>("User", UserSchema);

