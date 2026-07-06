"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery } from "convex/react";
import { UserButton, useClerk, useAuth } from "@clerk/nextjs";
import { useTheme } from "next-themes";
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PieChart,
  Receipt,
  Settings,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";

import { api } from "@studio-books/backend/convex/_generated/api";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderOpen },
  { href: "/team", label: "Team", icon: Users },
  { href: "/expenses", label: "Expenses", icon: Receipt },
  { href: "/profit", label: "Profit", icon: PieChart },
] as const;

const MORE_ITEMS = [
  { href: "/withdrawals", label: "Withdrawals", icon: Wallet },
  { href: "/zakat", label: "Zakat", icon: Calculator },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

const SIDEBAR_EXTRA_ITEMS = [
  { href: "/withdrawals", label: "Withdrawals", icon: Wallet },
  { href: "/zakat", label: "Zakat", icon: Calculator },
] as const;

function navActive(href: string, pathname: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function SbLogo({ size = 32 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="flex items-center justify-center rounded-lg bg-primary flex-shrink-0"
    >
      <span className="font-mono font-bold text-primary-foreground" style={{ fontSize: size * 0.44 }}>
        SB
      </span>
    </div>
  );
}

function SidebarNavLink({
  href,
  label,
  icon: Icon,
  active,
  collapsed,
}: {
  href: React.ComponentProps<typeof Link>["href"];
  label: string;
  icon: React.ElementType;
  active: boolean;
  collapsed: boolean;
}) {
  return (
    <Link
      href={href}
      title={collapsed ? label : undefined}
      className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13.5px] transition-colors min-h-[44px] ${
        collapsed ? "justify-center px-2" : ""
      } ${
        active
          ? "bg-primary/15 text-blue-300 font-medium"
          : "text-white/50 hover:text-white/75 hover:bg-white/5"
      }`}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      {!collapsed && <span>{label}</span>}
    </Link>
  );
}

function ThemeToggle({ collapsed }: { collapsed: boolean }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const isDark = theme === "dark";
  return (
    <button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`flex items-center rounded-lg p-2 text-white/40 hover:text-white/70 hover:bg-white/5 transition-colors min-h-[44px] ${
        collapsed ? "justify-center" : "gap-2 px-3"
      }`}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      {!collapsed && (
        <span className="text-xs">{isDark ? "Light mode" : "Dark mode"}</span>
      )}
    </button>
  );
}

function MobileMoreDrawer({
  open,
  onClose,
  pathname,
  myName,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  pathname: string;
  myName: string | null;
  onSignOut: () => void;
}) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const isDark = theme === "dark";

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/60 transition-opacity duration-300 md:hidden ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      />

      {/* Slide-up drawer */}
      <div
        className={`fixed bottom-0 left-0 right-0 z-50 bg-[#0F1B2D] rounded-t-2xl transition-transform duration-300 ease-out md:hidden`}
        style={{ transform: open ? "translateY(0)" : "translateY(100%)" }}
      >
        {/* Handle + header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <div className="flex items-center gap-2.5">
            <SbLogo size={26} />
            <span className="text-sm font-semibold text-white">Studio Books</span>
          </div>
          <button
            onClick={onClose}
            className="flex items-center justify-center w-8 h-8 rounded-full bg-white/8 text-white/60 hover:text-white transition-colors"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drag handle bar */}
        <div className="flex justify-center pb-1">
          <div className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        {/* Nav links */}
        <nav className="px-3 py-2 space-y-0.5">
          {MORE_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = navActive(href, pathname);
            return (
              <Link
                key={href}
                href={href}
                onClick={onClose}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-[14px] transition-colors min-h-[48px] ${
                  active
                    ? "bg-primary/15 text-blue-300 font-medium"
                    : "text-white/60 hover:text-white hover:bg-white/5"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Divider */}
        <div className="mx-4 h-px bg-white/10" />

        {/* Theme toggle */}
        <div className="px-3 py-2">
          {mounted && (
            <button
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="flex items-center gap-3 w-full rounded-xl px-4 py-3 text-[14px] text-white/60 hover:text-white hover:bg-white/5 transition-colors min-h-[48px]"
            >
              {isDark ? <Sun className="h-5 w-5 shrink-0" /> : <Moon className="h-5 w-5 shrink-0" />}
              <span>{isDark ? "Light mode" : "Dark mode"}</span>
              {/* Toggle pill */}
              <div className="ml-auto">
                <div className={`w-10 h-5 rounded-full flex items-center px-0.5 transition-colors ${isDark ? "bg-primary" : "bg-white/20"}`}>
                  <div className={`w-4 h-4 rounded-full bg-white transition-transform duration-200 ${isDark ? "translate-x-5" : "translate-x-0"}`} />
                </div>
              </div>
            </button>
          )}
        </div>

        {/* Divider */}
        <div className="mx-4 h-px bg-white/10" />

        {/* User row */}
        <div className="flex items-center gap-3 px-7 py-4">
          <UserButton />
          <div className="flex-1 min-w-0">
            {myName && (
              <p className="text-sm font-medium text-white truncate">{myName}</p>
            )}
            <p className="text-xs text-white/40">Signed in</p>
          </div>
          <button
            onClick={() => { onClose(); onSignOut(); }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-white/40 hover:text-red-400 hover:bg-white/5 transition-colors min-h-[40px]"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>

        {/* Safe area spacer for phones with home indicator */}
        <div className="h-safe-bottom pb-6" />
      </div>
    </>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut } = useClerk();
  const { isSignedIn, isLoaded } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const isOnboardingRoute = pathname === "/onboarding";
  const isAuthRoute = pathname.startsWith("/sign-in") || pathname.startsWith("/sign-up");

  const isOnboardingComplete = useQuery(
    api.settings.isOnboardingComplete,
    isLoaded && isSignedIn ? {} : "skip"
  );

  const myFounderKey = useQuery(
    api.settings.getMyFounderKey,
    isLoaded && isSignedIn ? {} : "skip"
  );
  const settings = useQuery(
    api.settings.getSettings,
    isLoaded && isSignedIn ? {} : "skip"
  );

  const myName = myFounderKey === "a"
    ? (settings?.founderAName || "Founder A")
    : myFounderKey === "b"
    ? (settings?.founderBName || "Founder B")
    : null;

  // Close drawer on navigation
  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (isSignedIn && isOnboardingComplete === false && !isOnboardingRoute) {
      router.replace("/onboarding");
    }
  }, [isSignedIn, isOnboardingComplete, isOnboardingRoute, router]);

  if (isAuthRoute || isOnboardingRoute) {
    return <>{children}</>;
  }

  if (!isLoaded || (isSignedIn && (isOnboardingComplete === undefined || isOnboardingComplete === false))) {
    return (
      <div className="flex h-svh items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  const moreIsActive = MORE_ITEMS.some(({ href }) => navActive(href, pathname));

  return (
    <div className="flex h-svh overflow-hidden bg-background">
      {/* ── Desktop sidebar ───────────────────────────────────── */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-[#0F1B2D] transition-all duration-200 ${
          collapsed ? "w-[64px]" : "w-[240px]"
        }`}
      >
        {/* Logo row */}
        <div
          className={`flex items-center gap-2.5 px-5 pb-7 pt-6 ${
            collapsed ? "justify-center px-0 py-5" : ""
          }`}
        >
          <SbLogo size={32} />
          {!collapsed && (
            <span className="text-[15px] font-semibold text-white tracking-tight truncate">
              Studio Books
            </span>
          )}
        </div>

        {/* Nav links */}
        <nav className="flex flex-1 flex-col gap-0.5 px-2.5">
          {NAV_ITEMS.map(({ href, label, icon }) => (
            <SidebarNavLink
              key={href}
              href={href}
              label={label}
              icon={icon}
              active={navActive(href, pathname)}
              collapsed={collapsed}
            />
          ))}

          <div className="my-2 h-px bg-white/8 mx-1" />

          {SIDEBAR_EXTRA_ITEMS.map(({ href, label, icon }) => (
            <SidebarNavLink
              key={href}
              href={href}
              label={label}
              icon={icon}
              active={navActive(href, pathname)}
              collapsed={collapsed}
            />
          ))}
        </nav>

        {/* Footer: Settings + collapse + user */}
        <div className="flex flex-col gap-1 border-t border-white/8 px-2.5 py-3">
          <SidebarNavLink
            href="/settings"
            label="Settings"
            icon={Settings}
            active={navActive("/settings", pathname)}
            collapsed={collapsed}
          />

          <div
            className={`flex items-center gap-2 py-1 ${
              collapsed ? "justify-center" : "px-1"
            }`}
          >
            <UserButton />
            {!collapsed && (
              <div className="flex flex-col min-w-0">
                {myName && (
                  <span className="text-xs font-medium text-white/70 truncate leading-tight">
                    {myName}
                  </span>
                )}
                <button
                  onClick={() => signOut({ redirectUrl: "/sign-in" })}
                  className="flex items-center gap-1 text-xs text-white/40 hover:text-red-400 transition-colors"
                >
                  <LogOut className="h-3 w-3" />
                  Logout
                </button>
              </div>
            )}
          </div>

          {collapsed && (
            <button
              onClick={() => signOut({ redirectUrl: "/sign-in" })}
              title="Logout"
              className="flex justify-center rounded-lg p-2 text-white/40 hover:text-red-400 hover:bg-white/5 transition-colors min-h-[44px] items-center"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}

          <ThemeToggle collapsed={collapsed} />

          {/* Collapse toggle */}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className={`flex items-center rounded-lg p-2 text-white/30 hover:text-white/60 hover:bg-white/5 transition-colors min-h-[44px] ${
              collapsed ? "justify-center" : "gap-2 px-3"
            }`}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span className="text-xs">Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ── Main content column ───────────────────────────────── */}
      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        {/* Page content — extra bottom padding on mobile for nav bar */}
        <main className="flex-1 overflow-y-auto pb-20 md:pb-0">{children}</main>

        {/* ── Mobile bottom navigation ──────────────────────── */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#0F1B2D] md:hidden">
          <div className="flex items-center justify-around px-1 py-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = navActive(href, pathname);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-2 transition-colors min-h-[52px] justify-center flex-1 ${
                    active ? "text-blue-300" : "text-white/50"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-[9px] leading-none">{label}</span>
                </Link>
              );
            })}

            {/* More button */}
            <button
              onClick={() => setMoreOpen(true)}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-2 transition-colors min-h-[52px] justify-center flex-1 ${
                moreIsActive || moreOpen ? "text-blue-300" : "text-white/50"
              }`}
            >
              <Menu className="h-5 w-5" />
              <span className="text-[9px] leading-none">More</span>
            </button>
          </div>
        </nav>

        {/* ── More drawer ──────────────────────────────────── */}
        <MobileMoreDrawer
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          pathname={pathname}
          myName={myName}
          onSignOut={() => signOut({ redirectUrl: "/sign-in" })}
        />
      </div>
    </div>
  );
}
