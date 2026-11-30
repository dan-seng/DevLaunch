import { notFound, redirect } from "next/navigation";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { scanToAnalysisResult } from "@/lib/scan-persistence";
import { Scan } from "@/models/Scan";
import { SavedScanView } from "@/components/saved-scan-view";

export default async function HistoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  const { id } = await params;
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(session.user.id)) {
    notFound();
  }

  await connectDB();
  const doc = await Scan.findOne({
    _id: new Types.ObjectId(id),
    userId: new Types.ObjectId(session.user.id),
  }).lean();

  if (!doc) {
    notFound();
  }

  const result = scanToAnalysisResult(doc);

  return (
    <SavedScanView
      scanId={doc._id.toString()}
      result={result}
      savedAt={(doc.createdAt ?? new Date()).toISOString()}
    />
  );
}

