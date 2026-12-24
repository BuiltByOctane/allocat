"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type SolarIconName } from "@/components/ui/Icon";
import { BrandLockup } from "@/components/brand/Brand";

const LINKS: { href: string; icon: SolarIconName; label: string }[] = [
  { href: "/admin", icon: "solar:chart-2-linear", label: "Overview" },
  { href: "/admin/growth", icon: "solar:graph-up-linear", label: "Growth" },
  { href: "/admin/users", icon: "solar:users-group-rounded-linear", label: "Users" },
  { href: "/admin/subscriptions", icon: "solar:crown-linear", label: "Subscriptions" },
  { href: "/admin/support", icon: "solar:inbox-linear", label: "Support" },
  { href: "/admin/waitlist", icon: "solar:smartphone-2-linear", label: "iOS waitlist" },
  { href: "/admin/broadcast", icon: "solar:megaphone-linear", label: "Broadcast" },
  { href: "/admin/config", icon: "solar:tuning-2-linear", label: "Config" },
];

/** Product & GTM handbook - a private claude.ai artifact, opened in a new tab. */
const HANDBOOK_URL = "https://claude.ai/artifact/DKEKbFxELMbwZQccXeNemY";

export function AdminNav() {
  const pathname = usePathname();

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin" className="hidden md:block px-3 text-[var(--text)]" aria-label="AlloCat admin">
        <BrandLockup className="h-7 w-auto" title="" />
      </Link>
      <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible">
        {LINKS.map((l) => {
          // Exact match for the index so every child route doesn't light it up.
          const active = l.href === "/admin" ? pathname === "/admin" : pathname.startsWith(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={`sidebar-link whitespace-nowrap ${active ? "is-active" : ""}`}
            >
              <Icon name={l.icon} />
              {l.label}
              <PendingDot />
            </Link>
          );
        })}
        <a
          href={HANDBOOK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="sidebar-link whitespace-nowrap"
        >
          <Icon name="solar:book-2-linear" />
          Handbook
          <Icon name="solar:arrow-right-up-linear" className="ml-auto" />
        </a>
      </nav>
    </div>
  );
}

/** Shows on the clicked link until its route renders - instant click feedback. */
function PendingDot() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={[
        "ml-auto size-1.5 rounded-full bg-current transition-opacity",
        pending ? "opacity-100 animate-pulse" : "opacity-0",
      ].join(" ")}
    />
  );
}
