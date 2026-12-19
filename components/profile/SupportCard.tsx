"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

/** Profile → Support row to the support page (help, feedback). Renders an `<li>`. */
export default function SupportRow() {
  return (
    <li>
      <Link href="/support" className="row">
        <span className="row-icon tone-red">
          <Icon name="solar:heart-bold" />
        </span>
        <span className="row-body">
          <span className="row-title">Support</span>
          <span className="row-subtitle">Help and feedback</span>
        </span>
        <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
      </Link>
    </li>
  );
}
