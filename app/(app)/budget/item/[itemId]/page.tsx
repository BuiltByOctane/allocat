import BudgetItemPage from "@/components/budget/BudgetItemPage";

export default async function BudgetItem({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const { itemId } = await params;
  return <BudgetItemPage itemId={itemId} />;
}
