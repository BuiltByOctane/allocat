import Link from "next/link";
import { requireAdmin } from "@/lib/admin/guard";
import { listFeedback } from "@/lib/admin/queries";
import { FeedbackList } from "@/components/admin/FeedbackList";

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ resolved?: string }>;
}) {
  await requireAdmin();
  const { resolved } = await searchParams;
  const includeResolved = resolved === "1";

  const feedback = await listFeedback(includeResolved);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={includeResolved ? "/admin/support" : "/admin/support?resolved=1"}
          className="ml-auto text-[13px] leading-[18px] text-muted-foreground hover:text-foreground underline underline-offset-4"
        >
          {includeResolved ? "Hide resolved" : "Show resolved"}
        </Link>
      </div>

      <FeedbackList rows={feedback} />
    </div>
  );
}
