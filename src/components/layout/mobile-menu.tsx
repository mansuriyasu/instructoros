"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "@/components/logo";
import { SidebarNav } from "./sidebar-nav";
import { SidebarUserCard } from "./sidebar-user-card";
import { WorkspaceSwitcher } from "./workspace-switcher";

/** Phone/tablet menu: the desktop sidebar's links in a panel that slides in from the left. */
export function MobileMenu() {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-secondary lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-6 w-6" />
        </button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-[min(320px,88vw)] flex-col gap-0 p-0 pb-[env(safe-area-inset-bottom)]">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <SheetDescription className="sr-only">Go to any section of the app.</SheetDescription>
        <Logo className="justify-start px-[22px] pb-4 pt-[22px]" imageClassName="w-[160px]" />
        <div className="flex-1 overflow-y-auto">
          <SidebarNav variant="tiles" onNavigate={() => setOpen(false)} />
        </div>
        <WorkspaceSwitcher />
        <SidebarUserCard />
      </SheetContent>
    </Sheet>
  );
}
