import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { serializeScanSummary } from "@/lib/scan-persistence";
import { Scan } from "@/models/Scan";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!Types.ObjectId.isValid(session.user.id)) {
    return NextResponse.json({ scans: [] });
  }

  await connectDB();
  const docs = await Scan.find({ userId: new Types.ObjectId(session.user.id) })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return NextResponse.json({
    scans: docs.map((doc) => serializeScanSummary(doc)),
  });
}

