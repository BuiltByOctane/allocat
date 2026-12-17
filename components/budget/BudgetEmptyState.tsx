import { Icon } from "@/components/ui/Icon";

export default function BudgetEmptyState({
  onSetup,
  carrySourceLabel,
  onCarry,
  periodLabel,
}: {
  onSetup?: () => void;
  /** When set, the primary CTA becomes "Copy from <month>" (one-tap carry). */
  carrySourceLabel?: string | null;
  onCarry?: () => void;
  /** The viewed cycle ("December 2026"), for the title. */
  periodLabel?: string;
}) {
  const canCarry = !!carrySourceLabel && !!onCarry;
  return (
    <div className="empty" id="budget-empty-state">
      <span className="empty-icon">
        <Icon name="solar:calendar-add-bold" />
      </span>
      <p className="empty-title">{periodLabel ? `No budget for ${periodLabel} yet` : "No budget for this cycle yet"}</p>
      <p className="empty-text">
        {canCarry
          ? `Pick up where you left off: copy ${carrySourceLabel}'s budget, or start fresh.`
          : "Set a total and a few categories. You can fine-tune anytime."}
      </p>
      {canCarry ? (
        <div className="btn-stack" style={{ alignSelf: "stretch", marginTop: 20 }}>
          <button type="button" className="btn btn--primary" onClick={onCarry}>
            <Icon name="solar:copy-linear" />
            Copy from {carrySourceLabel}
          </button>
          <button type="button" className="btn btn--plain" onClick={onSetup}>
            Start fresh
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn--tinted btn--sm" onClick={onSetup}>
          Set up budget
        </button>
      )}
    </div>
  );
}
