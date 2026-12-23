import LendPage from "@/components/debt/LendPage";

export default async function WealthLend({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LendPage lendId={decodeURIComponent(id)} />;
}
