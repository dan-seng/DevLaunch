import { auth } from "@/auth";
import { getDashboardData } from "@/lib/dashboard-data";
import { DashboardShell } from "@/components/dashboard-shell";
import ScanWorkspace from "@/components/scan-workspace";

export default async function ScanPage() {
  const session = await auth();
  if (session?.user?.id) {
    const data = await getDashboardData(session.user.id, session.user);
    return <DashboardShell data={data} initialSection="scan" />;
  }

  return <ScanWorkspace />;
}

