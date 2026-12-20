import { Suspense } from "react";
import { AppNav, AppNavFallback } from "@/components/layout/app-nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex w-full max-w-5xl items-center px-6 py-3 md:px-10">
          <Suspense fallback={<AppNavFallback />}>
            <AppNav />
          </Suspense>
        </div>
      </header>
      {children}
    </div>
  );
}
