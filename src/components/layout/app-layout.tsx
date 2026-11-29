"use client";

import { OfflineProvider, OfflineBanner } from "@/components/offline/offline-provider";
import { Header } from "./header";
import { BottomNav } from "./bottom-nav";
import { Sidebar } from "./sidebar";
import { WorkspaceSetupPrompt } from "./workspace-setup-prompt";
import Link from "next/link";
import { Lock } from "lucide-react";
import { useSession } from "@/firebase";
import { getWorkspaceAccess } from "@/lib/workspace-access";
import { PwaProvider } from '@/components/pwa/pwa-provider';
import { PageResumeRecovery } from './page-resume-recovery';
import { NotificationsProvider } from '@/hooks/use-notifications';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { tenant, canManageTenant } = useSession();
  const workspaceAccess = getWorkspaceAccess(tenant);
  const billingActionLabel = tenant?.subscriptionStatus === 'checkout_pending' ? 'Continue trial setup' : 'Start free trial';

  return (
    <OfflineProvider><NotificationsProvider><div className="flex min-h-screen bg-background">
      <PwaProvider />
      <PageResumeRecovery />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <Header />
        <OfflineBanner />
        {!workspaceAccess.canWrite && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 md:px-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 font-semibold">
                <Lock className="h-4 w-4" />
                This workspace is read-only until billing is active.
              </div>
              {canManageTenant && (
                <Link href="/app/billing" className="font-black underline underline-offset-4">
                  {billingActionLabel}
                </Link>
              )}
            </div>
          </div>
        )}
        <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-x-hidden p-4 pb-24 sm:px-5 md:px-8 md:pt-6 lg:px-[30px] lg:pt-[26px] lg:pb-[60px]">
          {children}
        </main>
      </div>
      <WorkspaceSetupPrompt />
      <BottomNav />
    </div></NotificationsProvider></OfflineProvider>
  );
}
