import { Suspense } from "react";
import WealthPage from "@/components/wealth/WealthPage";

export default function Wealth() {
  return (
    <Suspense>
      <WealthPage />
    </Suspense>
  );
}
