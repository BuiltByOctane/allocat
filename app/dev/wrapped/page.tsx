import { notFound } from "next/navigation";
import { WrappedPreview } from "@/components/wrapped/WrappedStory";
import { demoPayload, type DemoVariant } from "@/lib/wrapped/demo";

/**
 * Dev-only Wrapped preview with sample data: /dev/wrapped?v=full|manual|fresh.
 * 404 outside `next dev`, so it never ships as a reachable page.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { v } = await searchParams;
  const variant: DemoVariant = v === "manual" || v === "fresh" ? v : "full";
  return <WrappedPreview data={demoPayload(variant)} />;
}
