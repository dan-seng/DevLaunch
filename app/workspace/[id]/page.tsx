import { notFound, redirect } from "next/navigation";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { scanToAnalysisResult } from "@/lib/scan-persistence";
import { Scan } from "@/models/Scan";
import ScanWorkspace from "@/components/scan-workspace";
import { DashboardShell } from "@/components/dashboard-shell";
import { getDashboardData } from "@/lib/dashboard-data";
import { getAnalysis } from "@/services/analysis.service";

export default async function WorkspaceScanPage({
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

  const saved = scanToAnalysisResult(doc);
  const live = getAnalysis(saved.analysisId);

  const data = await getDashboardData(session.user.id, session.user);
  return <DashboardShell data={data} initialSection="scan">
    <ScanWorkspace key={id} initialResult={live ?? saved} initialScanId={id} savedOnly={!live} />
  </DashboardShell>;
}

