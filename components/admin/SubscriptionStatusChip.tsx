import type { SubscriptionStatus } from "@/lib/admin/queries";

const LABEL: Record<SubscriptionStatus, string> = {
  active: "Active",
  cancelling: "Cancelling",
  ended: "Ended",
};
const TONE: Record<SubscriptionStatus, string> = {
  active: "chip--positive",
  cancelling: "chip--warning",
  ended: "chip--neutral",
};

export function SubscriptionStatusChip({ status, sandbox }: { status: SubscriptionStatus; sandbox: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`chip ${TONE[status]}`}>{LABEL[status]}</span>
      {sandbox ? <span className="chip chip--neutral">Test</span> : null}
    </span>
  );
}
