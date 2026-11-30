import { redirect } from "next/navigation";

export default async function HistoryScanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/workspace/${encodeURIComponent(id)}`);
}
