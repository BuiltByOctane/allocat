import { redirect } from "next/navigation";

/** Old category detail links now open the Budget tab with that category selected. */
export default async function CategoryDetail({
  params,
}: {
  params: Promise<{ categoryId: string }>;
}) {
  const { categoryId } = await params;
  redirect(`/budget?category=${encodeURIComponent(categoryId)}`);
}
