"use client";

import type { MouseEvent, ReactNode } from "react";
import { Copy, Map as MapIcon, MapPinned, Navigation } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { NAVIGATION_APPS, getNavigationUrl, type NavigationApp } from "@/lib/navigation";

const APP_ICONS: Record<NavigationApp, typeof Navigation> = {
  waze: Navigation,
  google: MapPinned,
  apple: MapIcon,
};

// Cards around these controls open on click; keep taps here from reaching them.
const stopPropagation = (event: MouseEvent) => event.stopPropagation();

function useCopyAddress(address: string) {
  const { toast } = useToast();
  return async () => {
    try {
      await navigator.clipboard.writeText(address);
      toast({ title: "Address copied", description: address });
    } catch {
      toast({ variant: "destructive", title: "Could not copy the address" });
    }
  };
}

/**
 * Wraps a trigger (address, navigate icon) in a menu that asks which app to
 * open. Non-modal so it never locks the page while the phone switches apps,
 * which also means it must not close when a surrounding popup takes focus.
 */
export function NavigateMenu({ address, children }: { address: string; children: ReactNode }) {
  const copyAddress = useCopyAddress(address);

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild onClick={stopPropagation}>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        // pointer-events-auto: an open popup turns taps off on <body>, and a
        // non-modal menu doesn't turn them back on for itself.
        className="pointer-events-auto w-56 rounded-xl p-1.5"
        onClick={stopPropagation}
        // Inside a popup, the popup pulls focus back as soon as this opens.
        // Ignore that so the menu stays open; tapping outside or Escape still closes it.
        onFocusOutside={event => event.preventDefault()}
      >
        <DropdownMenuLabel className="truncate text-xs font-medium text-muted-foreground">{address}</DropdownMenuLabel>
        {NAVIGATION_APPS.map(({ id, label }) => {
          const Icon = APP_ICONS[id];
          return (
            <DropdownMenuItem key={id} asChild className="cursor-pointer rounded-md">
              <a href={getNavigationUrl(id, address)} target="_blank" rel="noopener noreferrer">
                <Icon className="mr-2 h-4 w-4" />
                Open in {label}
              </a>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void copyAddress()} className="cursor-pointer rounded-md">
          <Copy className="mr-2 h-4 w-4" />
          Copy address
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One-tap row: copy the address or open it straight in Waze, Google Maps or Apple Maps. */
export function AddressActions({ address, className }: { address: string; className?: string }) {
  const copyAddress = useCopyAddress(address);

  return (
    <div className={cn("flex flex-wrap gap-2", className)} onClick={stopPropagation}>
      <Button type="button" variant="outline" size="sm" onClick={() => void copyAddress()} className="h-8 rounded-full px-3 text-xs font-semibold">
        <Copy className="mr-1.5 h-3.5 w-3.5" />
        Copy
      </Button>
      {NAVIGATION_APPS.map(({ id, label }) => {
        const Icon = APP_ICONS[id];
        return (
          <Button key={id} asChild variant="outline" size="sm" className="h-8 rounded-full px-3 text-xs font-semibold">
            <a href={getNavigationUrl(id, address)} target="_blank" rel="noopener noreferrer" aria-label={`Open in ${label}`}>
              <Icon className="mr-1.5 h-3.5 w-3.5" />
              {id === "google" ? "Google" : id === "apple" ? "Apple" : label}
            </a>
          </Button>
        );
      })}
    </div>
  );
}
