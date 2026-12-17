import GoalPage from "@/components/goals/GoalPage";

export default async function WealthGoal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GoalPage goalId={decodeURIComponent(id)} />;
}
