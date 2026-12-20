"use client";

import { usePathname } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import {
  BarChart3,
  Calendar,
  History,
  Search,
  Settings,
  Bell,
  Tags,
  DollarSign,
  MoreHorizontal,
  ChevronLeft,
  Users,
} from "lucide-react";
import Image from "next/image";
import { GlassCard } from "@/components/liquid-glass";
import { useEffect, useState, type ReactNode } from "react";
import { ProfileMenu } from "./profile-menu";
import { WorkspaceSwitcher, type SwitcherWorkspace } from "./workspace-switcher";
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerPopup,
  DrawerPortal,
  DrawerTitle,
  DrawerTrigger,
  DrawerViewport,
} from "@/components/ui/drawer";

export interface AppShellProps {
  children: ReactNode;
  email: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  signOutAction: () => Promise<void>;
  /**
   * UC-36 iOS look: the page's way back (e.g. a month back to Home). On phones
   * it is the round back button of the top bar; the page keeps its own text
   * link for desktop only (`lg:` and up).
   */
  back?: { href: string; label: string };
}

/**
 * UC-31 §4.12: the header switcher chip, only in multi-workspace mode. `null`
 * (single-workspace mode) hides it. The Workspaces nav entry is always there
 * (PO decision 2026-11-27).
 */
export interface WorkspaceSwitcherInfo {
  activeId: string;
  workspaces: SwitcherWorkspace[];
}

interface NavItem {
  href: string;
  icon: typeof Calendar;
  labelKey: string;
  testId: string;
}

const WORKSPACES_ITEM: NavItem = {
  href: "/workspaces",
  icon: Users,
  labelKey: "workspaces",
  testId: "nav-workspaces",
};

// Workspaces is its own section in every mode (PO decision 2026-11-27):
// desktop sidebar before Settings, last item of the mobile More sheet.
const DESKTOP_ITEMS: NavItem[] = [
  { href: "/", icon: Calendar, labelKey: "home", testId: "nav-home" },
  { href: "/stats", icon: BarChart3, labelKey: "stats", testId: "nav-stats" },
  { href: "/templates", icon: DollarSign, labelKey: "templates", testId: "nav-templates" },
  { href: "/search", icon: Search, labelKey: "search", testId: "nav-search" },
  { href: "/annuals", icon: Bell, labelKey: "annuals", testId: "nav-annuals" },
  { href: "/categories", icon: Tags, labelKey: "categories", testId: "nav-categories" },
  { href: "/history", icon: History, labelKey: "history", testId: "nav-history" },
  WORKSPACES_ITEM,
  { href: "/settings", icon: Settings, labelKey: "settings", testId: "nav-settings" },
];

const MOBILE_PRIMARY: NavItem[] = [
  { href: "/", icon: Calendar, labelKey: "home", testId: "nav-home" },
  { href: "/stats", icon: BarChart3, labelKey: "stats", testId: "nav-stats" },
  { href: "/templates", icon: DollarSign, labelKey: "templates", testId: "nav-templates" },
];

const MORE_ITEMS: NavItem[] = [
  { href: "/search", icon: Search, labelKey: "search", testId: "nav-search" },
  { href: "/annuals", icon: Bell, labelKey: "annuals", testId: "nav-annuals" },
  { href: "/categories", icon: Tags, labelKey: "categories", testId: "nav-categories" },
  { href: "/history", icon: History, labelKey: "history", testId: "nav-history" },
  WORKSPACES_ITEM,
];

const MOBILE_SETTINGS: NavItem = {
  href: "/settings",
  icon: Settings,
  labelKey: "settings",
  testId: "nav-settings",
};

function isActiveRoute(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/" || pathname.startsWith("/months/");
  }
  return pathname.startsWith(href);
}

function isMoreActive(pathname: string): boolean {
  return MORE_ITEMS.some((item) => isActiveRoute(pathname, item.href));
}

function navClass(active: boolean, extra = ""): string {
  // iPad-style sidebar row: the selected row is filled with the tint colour.
  return `flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-medium transition-colors ${
    active
      ? "bg-primary text-primary-foreground"
      : "text-sidebar-foreground hover:bg-sidebar-accent"
  } ${extra}`;
}

function mobileItemClass(active: boolean): string {
  // One tab of the floating glass tab bar (iOS 26): icon over a 10pt label,
  // the selected tab tinted and sitting on a soft fill.
  return `relative z-10 flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] leading-tight font-semibold transition-colors ${
    active ? "bg-[var(--ios-fill)] text-primary" : "text-foreground"
  }`;
}

/** The page's large title (its h1), shown small in the top bar once it scrolls away. */
function usePageTitle(pathname: string): { title: string; collapsed: boolean } {
  const [title, setTitle] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const h1 = document.querySelector("main h1");
    /* eslint-disable react-hooks/set-state-in-effect -- mirrors the page's DOM */
    setTitle(h1?.textContent?.trim() ?? "");
    setCollapsed(false);
    /* eslint-enable react-hooks/set-state-in-effect */
    if (!h1) return;
    const io = new IntersectionObserver(
      ([entry]) => setCollapsed(!entry.isIntersecting),
      { rootMargin: "-72px 0px 0px 0px" },
    );
    io.observe(h1);
    return () => io.disconnect();
  }, [pathname]);
  return { title, collapsed };
}

export function AppShellClient({
  children,
  email,
  displayName,
  avatarUrl,
  signOutAction,
  back,
  workspace,
}: AppShellProps & { workspace: WorkspaceSwitcherInfo | null }) {
  const t = useTranslations("nav");
  const tApp = useTranslations("app");
  const pathname = usePathname();
  const { title, collapsed } = usePageTitle(pathname);
  const wide = pathname.startsWith("/stats");
  // The header workspace picker (§4.12, PO decision 2026-11-27).
  const switcher = (tone: "bar" | "page") =>
    workspace ? (
      <WorkspaceSwitcher workspaces={workspace.workspaces} activeId={workspace.activeId} tone={tone} />
    ) : null;

  return (
    <div className="flex min-h-svh">
      <aside className="bg-sidebar text-sidebar-foreground fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-sidebar-border lg:flex">
        <div className="flex h-16 items-center gap-2 px-4">
          <Image
            src="/images/logo.png"
            alt={tApp("name")}
            width={32}
            height={32}
            className="rounded-lg"
          />
          <span className="text-sidebar-foreground text-[15px] font-bold">
            {tApp("name")}
          </span>
        </div>
        <nav className="flex flex-1 flex-col gap-1 p-4">
          {DESKTOP_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActiveRoute(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-testid={item.testId}
                className={navClass(active)}
              >
                <Icon className="size-5 shrink-0" />
                {t(item.labelKey)}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/*
        Mobile top bar (iOS 26 navigation bar). The page draws edge to edge
        (viewport-fit=cover) under a translucent status bar, so the bar pads
        itself down by the top safe area: its buttons sit below the clock /
        Dynamic Island, where taps reach the page. No solid bar: round glass
        buttons float over the content, and once the page's large title has
        scrolled away a soft blur fades in behind them with the title small in
        the middle.
      */}
      <header
        className="pointer-events-none fixed inset-x-0 top-0 z-40 lg:hidden"
        style={{
          paddingTop: "env(safe-area-inset-top)",
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        }}
        data-testid="mobile-top-bar"
      >
        <div
          aria-hidden
          className="bg-background absolute inset-0 border-b border-[var(--ios-separator)] transition-opacity duration-300"
          style={{ opacity: collapsed ? 1 : 0 }}
        />
        <div className="relative flex h-15 items-center gap-2 px-4">
          <div className="pointer-events-auto flex min-w-11 shrink-0 items-center">
            {back ? (
              <Link
                href={back.href}
                aria-label={back.label}
                data-testid="nav-back"
                className="bg-card/75 text-foreground flex size-11 items-center justify-center rounded-full border border-black/5 shadow-[0_4px_16px_rgba(0,0,0,0.12)] backdrop-blur-xl backdrop-saturate-150 transition-transform active:scale-95 dark:border-white/15"
              >
                <ChevronLeft className="size-6" strokeWidth={2.4} aria-hidden />
              </Link>
            ) : (
              <Link href="/" aria-label={tApp("name")} className="flex size-11 items-center justify-center">
                <Image src="/images/logo.png" alt="" width={32} height={32} className="rounded-[0.55rem]" />
              </Link>
            )}
          </div>
          <span
            aria-hidden
            className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold transition-opacity duration-300 first-letter:uppercase"
            style={{ opacity: collapsed ? 1 : 0 }}
          >
            {title}
          </span>
          <div className="pointer-events-auto flex min-w-11 shrink-0 items-center justify-end gap-2">
            {workspace && <div className="min-w-0">{switcher("bar")}</div>}
            <ProfileMenu
              variant="bar"
              email={email}
              displayName={displayName}
              avatarUrl={avatarUrl}
              signOutAction={signOutAction}
            />
          </div>
        </div>
      </header>

      <main className="flex-1 pt-(--app-top-offset) pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-60">
        <div
          className={`mx-auto w-full py-6 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] md:py-8 md:pr-[max(1.5rem,env(safe-area-inset-right))] md:pl-[max(1.5rem,env(safe-area-inset-left))] ${wide ? "max-w-6xl" : "max-w-4xl"}`}
        >
          <div className={`mb-4 hidden items-center lg:flex ${workspace ? "justify-between" : "justify-end"}`}>
            {switcher("page")}
            <ProfileMenu
              email={email}
              displayName={displayName}
              avatarUrl={avatarUrl}
              signOutAction={signOutAction}
            />
          </div>
          {children}
        </div>
      </main>

      {/*
        Floating glass tab bar (iOS 26). The nav itself is a transparent strip
        flush with the screen bottom whose padding is exactly the home
        indicator's safe area; the glass pill floats inside it.

        v0.24.5: a scrim sits behind the pill — it fades into the page colour
        and runs well past the bottom edge, so the list never shows below or
        around the dock (iOS Safari also paints the page under its own
        toolbar, where a bare `bottom: 0` strip leaves it uncovered).
      */}
      <nav
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 lg:hidden"
        style={{
          paddingBottom: "env(safe-area-inset-bottom)",
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        }}
        data-testid="mobile-nav"
      >
       <div
         aria-hidden
         data-testid="mobile-nav-scrim"
         className="dock-scrim pointer-events-none absolute inset-x-0 -top-6 -bottom-40"
       />
       <div className="relative px-3 pb-2">
        <GlassCard live className="pointer-events-auto relative mx-auto flex h-[3.875rem] max-w-lg items-center gap-0.5 rounded-full px-1.5">
        {MOBILE_PRIMARY.map((item) => {
          const Icon = item.icon;
          const active = isActiveRoute(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              data-testid={item.testId}
              className={mobileItemClass(active)}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="size-[1.375rem] shrink-0" />
              {t(item.labelKey)}
            </Link>
          );
        })}
        <Drawer>
          <DrawerTrigger
            data-testid="nav-more"
            className={mobileItemClass(isMoreActive(pathname))}
            aria-current={isMoreActive(pathname) ? "page" : undefined}
          >
            <MoreHorizontal className="size-[1.375rem] shrink-0" />
            {t("more")}
          </DrawerTrigger>
          <DrawerPortal>
            <DrawerBackdrop />
            <DrawerViewport>
              <DrawerPopup>
                <DrawerContent>
                  <DrawerTitle>{t("more")}</DrawerTitle>
                  <ul className="ios-list bg-background">
                    {MORE_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active = isActiveRoute(pathname, item.href);
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            data-testid={`${item.testId}-more`}
                            className={`flex min-h-12 items-center gap-3 px-4 py-2.5 text-[15px] ${
                              active ? "text-primary font-semibold" : "text-foreground active:bg-[var(--ios-fill)]"
                            }`}
                          >
                            <Icon className="size-5 shrink-0" />
                            {t(item.labelKey)}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </DrawerContent>
              </DrawerPopup>
            </DrawerViewport>
          </DrawerPortal>
        </Drawer>
        <Link
          href={MOBILE_SETTINGS.href}
          data-testid={MOBILE_SETTINGS.testId}
          className={mobileItemClass(isActiveRoute(pathname, MOBILE_SETTINGS.href))}
          aria-current={isActiveRoute(pathname, MOBILE_SETTINGS.href) ? "page" : undefined}
        >
          <Settings className="size-[1.375rem] shrink-0" />
          {t("settings")}
        </Link>
        </GlassCard>
       </div>
      </nav>
    </div>
  );
}
