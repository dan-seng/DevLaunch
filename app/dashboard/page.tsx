import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getDashboardData } from "@/lib/dashboard-data";
import { DashboardShell } from "@/components/dashboard-shell";

const ALLOWED_SECTIONS = new Set(["home", "scan", "compare", "leaderboard", "notifications"]);

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string; attach?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  const { section, attach } = await searchParams;
  const initialSection =
    section && ALLOWED_SECTIONS.has(section)
      ? (section as "home" | "scan" | "compare" | "leaderboard" | "notifications")
      : "home";

  const data = await getDashboardData(session.user.id, session.user);
  return (
    <DashboardShell
      data={data}
      initialSection={initialSection}
      initialAttachId={attach}
    />
  );
}
