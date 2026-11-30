import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { publishPost } from "@/lib/publish-post";
import { Post } from "@/models/Post";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || !Types.ObjectId.isValid(session.user.id)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const viewerId = new Types.ObjectId(session.user.id);
  const posts = await Post.find({
    $or: [{ visibility: "public" }, { visibility: { $exists: false } }, { userId: viewerId }],
  })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();

  return NextResponse.json({
    posts: posts.map((p) => ({
      id: p._id.toString(),
      userId: p.userId.toString(),
      text: p.text,
      scanId: p.scanId?.toString() ?? null,
      createdAt: (p.createdAt ?? new Date()).toISOString(),
    })),
  });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in to publish." }, { status: 401 });
  }

  const rawBody = await request.json().catch(() => null);
  const result = await publishPost(session.user.id, rawBody);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ id: result.id }, { status: 201 });
}
