import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getDashboardData } from "@/lib/dashboard-data";
import { DashboardShell } from "@/components/dashboard-shell";

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ repo?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  const data = await getDashboardData(session.user.id, session.user);
  const { repo } = await searchParams;
  return <DashboardShell data={data} initialSection="compare" initialCompareRepo={repo} />;
}

