import { notFound } from "next/navigation";
import { FestivePreview } from "./FestivePreview";

/**
 * Dev-only preview of the seasonal decorations with tour mock data:
 * /dev/festive (dashboard) or /dev/festive?v=profile. 404 outside `next dev`.
 * Decorations still follow the real gates (season, flag, Profile toggle).
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { v } = await searchParams;
  return <FestivePreview view={v === "profile" ? "profile" : "dashboard"} />;
}
