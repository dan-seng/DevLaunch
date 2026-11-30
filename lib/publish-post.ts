import "server-only";
import { Types } from "mongoose";
import { z } from "zod";
import { connectDB } from "./mongodb";
import { Post } from "../models/Post";
import { Scan } from "../models/Scan";

const draft = z.object({
  text: z.string().trim().max(2000).default(""),
  scanId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
}).strict().refine(value => Boolean(value.text || value.scanId));

export async function publishPost(authorId: string, input: unknown) {
  if (!Types.ObjectId.isValid(authorId)) return { status: 401, error: "Sign in to publish." } as const;
  const parsed = draft.safeParse(input);
  if (!parsed.success) return { status: 400, error: "Enter up to 2,000 characters or attach a saved scan." } as const;
  const { text, scanId } = parsed.data;
  await connectDB();
  const userId = new Types.ObjectId(authorId);
  if (scanId && !await Scan.exists({ _id: scanId, userId })) {
    return { status: 404, error: "Attached scan is unavailable." } as const;
  }
  const post = await Post.create({ userId, text, scanId: scanId ? new Types.ObjectId(scanId) : undefined });
  return { status: 201, id: post._id.toString() } as const;
}
