import { requireAdmin } from "@/lib/admin/guard";
import { listCampaigns } from "@/lib/admin/queries";
import { BroadcastForm } from "@/components/admin/BroadcastForm";
import { ago, num } from "@/lib/admin/format";
import { isSegment } from "@/lib/admin/segments";

export default async function AdminBroadcastPage({
  searchParams,
}: {
  searchParams: Promise<{ segment?: string }>;
}) {
  await requireAdmin();
  const { segment } = await searchParams;
  const campaigns = await listCampaigns();

  return (
    <div className="flex flex-col gap-5">
      <BroadcastForm initialSegment={isSegment(segment) ? segment : "all"} />

      <section>
        <h2 className="text-[12px] leading-[16px] font-semibold uppercase tracking-[0.04em] text-muted-foreground mb-2.5">Past campaigns</h2>
        {campaigns.length === 0 ? (
          <p className="text-[13px] leading-[18px] text-muted-foreground">Nothing sent yet.</p>
        ) : (
          <div className="card p-0 divide-y divide-border">
            {campaigns.map((c) => (
              <div key={c.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] leading-[18px] font-semibold">{c.title}</span>
                  <span className="text-[13px] leading-[18px] text-muted-foreground font-mono">
                    {num(c.sent_count)} sent · {num(c.failed_count)} failed · {c.segment} · {ago(c.created_at)}
                  </span>
                </div>
                <p className="text-[13px] leading-[18px] text-muted-foreground">{c.body}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
