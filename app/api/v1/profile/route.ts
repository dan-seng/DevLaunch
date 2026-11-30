import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(80, "Name is too long").optional(),
    bio: z.string().trim().max(280, "Bio must be 280 characters or fewer").optional(),
  })
  .strict()
  .refine((data) => data.name !== undefined || data.bio !== undefined, {
    message: "Provide name or bio to update",
  });

export async function PATCH(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!Types.ObjectId.isValid(session.user.id)) {
    return NextResponse.json({ error: "Invalid user id" }, { status: 400 });
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile data" },
      { status: 400 }
    );
  }

  const updateSet: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) {
    updateSet.name = parsed.data.name;
  }
  if (parsed.data.bio !== undefined) {
    updateSet.bio = parsed.data.bio;
    updateSet.bioCustomized = true;
  }

  await connectDB();
  const updated = await User.findByIdAndUpdate(
    new Types.ObjectId(session.user.id),
    { $set: updateSet },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({
    name: updated.name ?? updated.username,
    username: updated.username,
    bio: updated.bio ?? "",
  });
}
