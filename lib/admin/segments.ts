/**
 * Broadcast audiences. Shared by the server fan-out (lib/server/push-broadcast.ts)
 * and the admin form, which cannot import that server-only module.
 */
export type Segment = "all" | "android" | "web" | "inactive_7d" | "founders" | "founders_unbought";

export const SEGMENTS: Array<{ id: Segment; label: string; hint: string }> = [
  { id: "all", label: "Everyone", hint: "Every subscribed device" },
  { id: "android", label: "Android", hint: "Last opened the native shell" },
  { id: "web", label: "Web / PWA", hint: "Never opened the native shell" },
  { id: "inactive_7d", label: "Inactive 7d", hint: "Not seen in the last week" },
  { id: "founders", label: "Founding members", hint: "Every founding member" },
  {
    id: "founders_unbought",
    label: "Founders, not bought",
    hint: "Founding members with no Premium subscription yet",
  },
];

export function isSegment(s: string | null | undefined): s is Segment {
  return SEGMENTS.some((x) => x.id === s);
}
