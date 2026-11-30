import "server-only";
import { Schema, deleteModel, model, models, type HydratedDocument, type Model, type Types } from "mongoose";

export interface PostAttrs {
  userId: Types.ObjectId;
  text: string;
  scanId?: Types.ObjectId;
  visibility?: "public" | "followers";
  createdAt?: Date;
  updatedAt?: Date;
}

export type PostDocument = HydratedDocument<PostAttrs> & {
  createdAt: Date;
  updatedAt: Date;
};

const PostSchema = new Schema<PostAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, trim: true, maxlength: 2000, default: "" },
    scanId: { type: Schema.Types.ObjectId, ref: "Scan" },
    visibility: { type: String, enum: ["public", "followers"], default: "public" },
  },
  { timestamps: true, collection: "neptune_posts" }
);

PostSchema.index({ createdAt: -1 });
PostSchema.index({ userId: 1, createdAt: -1 });

if (
  models.Post &&
  (models.Post.collection.name !== "neptune_posts" || !models.Post.schema.path("text"))
) {
  deleteModel("Post");
}

export const Post: Model<PostAttrs> =
  (models.Post as Model<PostAttrs> | undefined) ?? model<PostAttrs>("Post", PostSchema);
