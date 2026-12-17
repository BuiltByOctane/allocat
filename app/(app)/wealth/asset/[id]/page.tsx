import AssetPage from "@/components/net-worth/AssetPage";

export default async function WealthAsset({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AssetPage assetId={decodeURIComponent(id)} />;
}
