import { notFound } from "next/navigation";
import { FestivePreview } from "./FestivePreview";

/**
 * Dev-only preview of the seasonal decorations on the real dashboard + dock,
 * with tour mock data: /dev/festive. 404 outside `next dev`.
 * Decorations still follow the real gates (season, flag, Profile toggle).
 */
export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <FestivePreview />;
}
