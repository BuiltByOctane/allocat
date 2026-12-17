"use client";

import GoalsPage, { type GoalRow } from "@/components/goals/GoalsPage";
import { useTour } from "@/lib/tour/useTour";
import { useTourDriver } from "@/lib/tour/useTourDriver";
import { mockGoalsData } from "@/lib/tour/mockData";

export default function GoalsScreen() {
  const tour = useTour();
  const tourActive = tour.isPageTourActive("goals");
  useTourDriver("goals");

  return <GoalsPage overrideGoals={tourActive ? (mockGoalsData as GoalRow[]) : undefined} />;
}
