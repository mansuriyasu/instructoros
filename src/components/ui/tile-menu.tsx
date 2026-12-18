"use client";

import * as React from "react";
import { X } from "lucide-react";
import { DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** Tile colours (background, border, text/icon) shared by every tile menu. */
export const TILE_TONES = {
  green: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 focus:bg-emerald-100 focus:text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
  indigo: "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 focus:bg-indigo-100 focus:text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300",
  orange: "border-orange-200 bg-orange-50 text-orange-600 hover:bg-orange-100 focus:bg-orange-100 focus:text-orange-700 dark:border-orange-900 dark:bg-orange-950/50 dark:text-orange-300",
  violet: "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 focus:bg-violet-100 focus:text-violet-800 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-200",
  teal: "border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100 focus:bg-teal-100 focus:text-teal-800 dark:border-teal-900 dark:bg-teal-950/50 dark:text-teal-300",
  blue: "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 focus:bg-blue-100 focus:text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200",
  sky: "border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 focus:bg-sky-100 focus:text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200",
  pink: "border-pink-200 bg-pink-50 text-pink-700 hover:bg-pink-100 focus:bg-pink-100 focus:text-pink-800 dark:border-pink-900 dark:bg-pink-950/50 dark:text-pink-200",
  yellow: "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 focus:bg-amber-100 focus:text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  amber: "border-orange-200 bg-orange-50/70 text-orange-700/90 hover:bg-orange-100 focus:bg-orange-100 focus:text-orange-800 dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-300",
  slate: "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 focus:bg-slate-200 focus:text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200",
  red: "border-red-200 bg-red-50 text-red-600 hover:bg-red-100 focus:bg-red-100 focus:text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-400",
} as const;

export type TileTone = keyof typeof TILE_TONES;

/** Classes for one tile: icon above a short label, square, coloured by tone. */
export function tileClassName(tone: TileTone, options: { active?: boolean; className?: string } = {}) {
  return cn(
    "flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center text-[13px] font-medium leading-tight shadow-sm outline-none transition-transform active:scale-95",
    "[&_svg]:pointer-events-none [&_svg]:size-7 [&_svg]:shrink-0",
    "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
    TILE_TONES[tone],
    options.active && "ring-2 ring-primary ring-offset-2 ring-offset-background font-bold",
    options.className,
  );
}

/** The frosted card a tile menu sits in. Pass the column count that suits the number of tiles. */
export const TileMenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuContent>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuContent> & { title?: string; columns?: 2 | 3 }
>(({ className, title, columns = 3, children, sideOffset = 8, collisionPadding = 12, ...props }, ref) => (
  <DropdownMenuContent
    ref={ref}
    sideOffset={sideOffset}
    collisionPadding={collisionPadding}
    className={cn(
      "rounded-3xl border-white/70 bg-white/85 p-3 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/90",
      columns === 3 ? "w-[min(20rem,calc(100vw-2rem))]" : "w-[min(14rem,calc(100vw-2rem))]",
      className,
    )}
    {...props}
  >
    {title && (
      <div className="mb-3 flex items-center border-b border-slate-200/80 pb-3 dark:border-white/10">
        {/* An item, so tapping the chip closes the menu like any other choice. */}
        <DropdownMenuItem
          aria-label={`Close ${title.toLowerCase()}`}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-slate-100 py-1.5 pl-3.5 pr-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 focus:bg-slate-200 focus:text-slate-600 dark:bg-white/10 dark:text-slate-300"
        >
          {title}
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-400 text-white dark:bg-slate-500">
            <X className="!size-3" strokeWidth={3} />
          </span>
        </DropdownMenuItem>
      </div>
    )}
    <TileGrid columns={columns}>{children}</TileGrid>
  </DropdownMenuContent>
));
TileMenuContent.displayName = "TileMenuContent";

export function TileGrid({ columns = 3, className, children }: { columns?: 2 | 3; className?: string; children: React.ReactNode }) {
  return <div className={cn("grid gap-2.5", columns === 3 ? "grid-cols-3" : "grid-cols-2", className)}>{children}</div>;
}

/** One tile inside a TileMenuContent. Use asChild to wrap a Link or <a>. */
export const TileMenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuItem> & { tone: TileTone; active?: boolean }
>(({ tone, active, className, ...props }, ref) => (
  <DropdownMenuItem ref={ref} aria-current={active || undefined} className={tileClassName(tone, { active, className })} {...props} />
));
TileMenuItem.displayName = "TileMenuItem";
