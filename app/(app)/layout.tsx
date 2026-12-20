import { Suspense } from "react";
import { AppNav, AppNavFallback } from "@/components/layout/app-nav";
import { requireAuth } from "@/lib/session";

async function AppNavWithMemberships() {
  const context = await requireAuth();
  const memberships = context.organizations.map((organization) => ({
    organizationId: organization.id,
    role: organization.role,
  }));

  return <AppNav memberships={memberships} />;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex w-full max-w-5xl items-center px-6 py-3 md:px-10">
          <Suspense fallback={<AppNavFallback />}>
            <AppNavWithMemberships />
          </Suspense>
        </div>
      </header>
      {children}
    </div>
  );
}
