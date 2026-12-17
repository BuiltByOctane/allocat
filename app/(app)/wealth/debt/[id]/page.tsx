import DebtDetailPage from "@/components/debt/DebtDetailPage";

export default async function WealthDebt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DebtDetailPage debtId={decodeURIComponent(id)} />;
}
