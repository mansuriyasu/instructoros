"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import {
  Home,
  Users,
  Wallet,
  History,
  Calendar,
  Settings,
  Shield,
  UserCog,
  CreditCard,
  BriefcaseBusiness,
  MapPin,
  Download,
  Upload,
} from "lucide-react"
import { useSession } from "@/firebase"
import type { AppRole } from "@/lib/auth-config"

export const navItems = [
  { href: "/app", label: "Home", icon: Home, exact: true, roles: ["schoolAdmin", "schoolInstructor", "soloInstructor", "mainAdmin"] },
  { href: "/admin", label: "Admin", icon: Shield, roles: ["mainAdmin"] },
  { href: "/app/team", label: "Team", icon: UserCog, roles: ["schoolAdmin", "mainAdmin"] },
  { href: "/app/students", label: "Students", icon: Users, roles: ["schoolAdmin", "schoolInstructor", "soloInstructor", "mainAdmin"] },
  { href: "/app/students/map", label: "Student Map", icon: MapPin, roles: ["schoolAdmin", "schoolInstructor", "soloInstructor", "mainAdmin"] },
  { href: "/app/payments", label: "POS", icon: Wallet, match: "/app/payments", roles: ["schoolAdmin", "schoolInstructor", "soloInstructor", "mainAdmin"] },
  { href: "/app/payments/history", label: "History", icon: History, roles: ["schoolAdmin", "schoolInstructor", "soloInstructor", "mainAdmin"] },
  { href: "/app/schedule", label: "Schedule", icon: Calendar, roles: ["schoolAdmin", "schoolInstructor", "soloInstructor", "mainAdmin"] },
  { href: "/app/offline", label: "Offline", icon: Download, roles: ["schoolAdmin", "schoolInstructor", "soloInstructor", "mainAdmin"] },
  { href: "/app/services", label: "Services", icon: BriefcaseBusiness, roles: ["schoolAdmin", "soloInstructor", "mainAdmin"] },
  { href: "/app/billing", label: "Billing", icon: CreditCard, roles: ["schoolAdmin", "soloInstructor", "mainAdmin"] },
  { href: "/app/settings?tab=import-export", label: "Import", icon: Upload, roles: ["schoolAdmin", "soloInstructor", "mainAdmin"] },
  { href: "/app/settings", label: "Settings", icon: Settings, roles: ["schoolAdmin", "schoolInstructor", "soloInstructor", "mainAdmin"] },
]

export function SidebarNav({ onNavigate }: { onNavigate?: () => void } = {}) {
  const pathname = usePathname()
  const { role, activeTenantId } = useSession()
  const visibleItems = navItems.filter(item => {
    if (!role || !(item.roles as AppRole[]).includes(role)) return false;
    if (role === "mainAdmin" && !activeTenantId && item.href !== "/admin") return false;
    return true;
  });

  // Highlight only the most specific match, so /app/students/map lights up
  // Student Map rather than Students too. Query-string items (Import) never
  // match a pathname and leave Settings highlighted.
  const activeHref = visibleItems
    .filter(({ href, exact, match }) => exact
      ? pathname === href
      : pathname === href || pathname.startsWith(`${match || href}/`) || pathname === match)
    .sort((a, b) => b.href.length - a.href.length)[0]?.href

  return (
    <nav className="flex flex-col gap-[3px] px-[14px] py-[6px]">
      {visibleItems.map(({ href, label, icon: Icon }) => {
        const isActive = href === activeHref

        return (
          <Link
            key={label}
            href={href}
            onClick={onNavigate}
            className={cn(
              "relative flex items-center gap-3 h-[44px] px-3 rounded-2xl text-[14px] transition duration-200 ease-out",
              isActive
                ? "bg-card text-foreground font-bold shadow-elevated"
                : "text-muted-foreground font-normal hover:bg-secondary/70 hover:text-foreground"
            )}
          >
            {isActive && (
                <span className="absolute -left-[3px] top-[12px] bottom-[12px] w-[3px] rounded-full bg-primary" />
            )}
            <Icon className={cn("w-[19px] h-[19px] shrink-0", isActive ? "stroke-primary" : "stroke-muted-foreground")} strokeWidth={1.9} />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
