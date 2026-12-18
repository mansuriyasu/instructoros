"use client";

import { format } from "date-fns";
import { NotificationsSheet } from "./notifications-sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LogoutButton } from "@/components/auth/logout-button";
import { TileGrid, TileMenuItem } from "@/components/ui/tile-menu";
import { useSession, useUser } from "@/firebase";
import { BriefcaseBusiness, CreditCard, Settings } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { WorkspaceSwitcher } from "./workspace-switcher";
import { MobileMenu } from "./mobile-menu";
import { getPageTitle } from "./page-title";
import { usePathname } from "next/navigation";

export function Header() {
  const { user } = useUser();
  const { role, tenant, canManageTenant } = useSession();
  const today = new Date();
  const dateLabel = format(today, "EEEE, MMMM d · yyyy");
  const pageTitle = getPageTitle(usePathname());

  return (
    <header className="sticky top-0 z-30 flex h-[62px] items-center justify-between border-b border-border/70 bg-background px-4 sm:px-6 lg:px-8">
      {/* Date — hidden on small screens where Logo is shown instead */}
      <div className="hidden text-[13px] font-medium text-[#8A8E96] lg:block">{dateLabel}</div>

      <div className="flex min-w-0 items-center gap-1 lg:hidden">
        <MobileMenu />
        {/* The logo lives in the menu; the header names the current page. */}
        {pageTitle ? (
          <h1 className="truncate text-xl font-black tracking-tight text-foreground">{pageTitle}</h1>
        ) : (
          <Logo imageClassName="text-xl" />
        )}
      </div>

      <div className="flex items-center gap-3">
        <NotificationsSheet triggerType="icon" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="rounded-full outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-opacity hover:opacity-80">
              <Avatar className="h-[38px] w-[38px] border border-[#E6E6E6]">
                <AvatarImage src={user?.photoURL || ""} alt={user?.displayName || "User"} />
                <AvatarFallback className="bg-gradient-to-br from-[#2C3038] to-[#15171C] text-[14px] font-bold text-white">
                  {user?.displayName
                    ? user.displayName
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .toUpperCase()
                        .slice(0, 2)
                    : "U"}
                </AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} collisionPadding={12} className="w-[min(18rem,calc(100vw-2rem))] rounded-3xl border-white/70 bg-white/90 p-2 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/90">
            <div className="flex items-center justify-start gap-2 p-2">
              <div className="flex flex-col space-y-1 leading-none">
                {user?.displayName && <p className="font-medium">{user.displayName}</p>}
                {user?.email && (
                  <p className="max-w-[15rem] truncate text-sm text-muted-foreground">{user.email}</p>
                )}
                {(tenant?.name || role) && (
                  <p className="max-w-[15rem] truncate text-xs text-muted-foreground">{tenant?.name || 'Main Admin'}</p>
                )}
              </div>
            </div>
            <div className="mt-1 space-y-2 border-t p-2">
              <WorkspaceSwitcher variant="menu" />
              <TileGrid columns={3}>
                {canManageTenant && (
                  <>
                    <TileMenuItem asChild tone="indigo">
                      <Link href="/app/billing">
                        <CreditCard strokeWidth={1.75} />
                        <span>Billing</span>
                      </Link>
                    </TileMenuItem>
                    <TileMenuItem asChild tone="pink">
                      <Link href="/app/services">
                        <BriefcaseBusiness strokeWidth={1.75} />
                        <span>Services</span>
                      </Link>
                    </TileMenuItem>
                  </>
                )}
                <TileMenuItem asChild tone="slate">
                  <Link href="/app/settings">
                    <Settings strokeWidth={1.75} />
                    <span>Settings</span>
                  </Link>
                </TileMenuItem>
              </TileGrid>
              <LogoutButton className="mt-1" />
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
