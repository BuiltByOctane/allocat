"use client";

import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";

const ChatDrawer = dynamic(() => import("@/components/ai/ChatDrawer"), { ssr: false });

/** AlloCat AI tab. */
export default function ChatScreen() {
  const router = useRouter();
  return <ChatDrawer open onClose={() => router.push("/dashboard")} />;
}
