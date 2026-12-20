"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { buildPath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Painel" },
  { href: "/clientes", label: "Clientes" },
  { href: "/atendimentos", label: "Atendimentos" },
];

function AppNavLinks({
  organizationId,
  pathname,
}: {
  organizationId?: string | null;
  pathname?: string | null;
}) {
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
        {NAV_ITEMS.map((item) => {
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

export function AppNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <AppNavLinks pathname={pathname} organizationId={searchParams.get("org")} />
  );
}

export function AppNavFallback() {
  return <AppNavLinks />;
}
