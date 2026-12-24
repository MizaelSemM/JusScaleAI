"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { buildPath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

type NavRole = "OWNER" | "ADMIN" | "MEMBER";

type NavMembership = {
  organizationId: string;
  role: NavRole;
};

const BASE_NAV_ITEMS = [
  { href: "/dashboard", label: "Painel" },
  { href: "/clientes", label: "Clientes" },
  { href: "/atendimentos", label: "Atendimentos" },
  { href: "/formularios", label: "Formulários" },
];

function canViewAudit(
  memberships: readonly NavMembership[],
  organizationId: string | null,
): boolean {
  if (memberships.length === 1) {
    return memberships[0]?.role === "OWNER" || memberships[0]?.role === "ADMIN";
  }

  if (!organizationId) {
    return false;
  }

  const membership = memberships.find(
    (item) => item.organizationId === organizationId,
  );

  return membership?.role === "OWNER" || membership?.role === "ADMIN";
}

function AppNavLinks({
  organizationId,
  pathname,
  memberships = [],
}: {
  organizationId?: string | null;
  pathname?: string | null;
  memberships?: readonly NavMembership[];
}) {
  const navItems = canViewAudit(memberships, organizationId ?? null)
    ? [...BASE_NAV_ITEMS, { href: "/auditoria", label: "Auditoria" }]
    : BASE_NAV_ITEMS;

  return (
    <nav
      aria-label="Navegação principal"
      className="flex w-full flex-wrap items-center gap-4"
    >
      <Link
        href={buildPath("/dashboard", { org: organizationId })}
        className="text-lg font-semibold tracking-tight"
      >
        JusScale AI
      </Link>
      <div className="flex items-center gap-1">
        {navItems.map((item) => {
          const active =
            pathname === item.href || pathname?.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={buildPath(item.href, { org: organizationId })}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-sm transition-colors",
                active
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function AppNav({
  memberships,
}: {
  memberships: readonly NavMembership[];
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <AppNavLinks
      pathname={pathname}
      organizationId={searchParams.get("org")}
      memberships={memberships}
    />
  );
}

export function AppNavFallback() {
  return <AppNavLinks />;
}
