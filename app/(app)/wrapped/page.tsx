import type { Metadata } from "next";
import WrappedStory from "@/components/wrapped/WrappedStory";

export const metadata: Metadata = { title: "Your 2026, wrapped · AlloCat" };

export default function Page() {
  return <WrappedStory />;
}
