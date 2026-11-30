import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { scanToAnalysisResult } from "@/lib/scan-persistence";
import { Scan } from "@/models/Scan";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(session.user.id)) {
    return NextResponse.json({ error: "Invalid scan id" }, { status: 400 });
  }

  await connectDB();
  const doc = await Scan.findOne({
    _id: new Types.ObjectId(id),
    userId: new Types.ObjectId(session.user.id),
  }).lean();

  if (!doc) {
    return NextResponse.json({ error: "Scan not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: doc._id.toString(),
    createdAt: (doc.createdAt ?? new Date()).toISOString(),
    result: scanToAnalysisResult(doc),
  });
}

