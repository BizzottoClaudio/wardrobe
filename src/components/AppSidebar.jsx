import { Broom, Gear, MagicWand, Palette } from "@phosphor-icons/react";
import { cn } from "cn";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { aiModeBadge } from "./AiModeBadge.jsx";
import { PAGES } from "../navigation.js";
import { SETTINGS_TABS } from "../settings-tabs.js";

/** Appearance is chosen in the Settings window only (`sidebar: false`). */
const SIDEBAR_TABS = SETTINGS_TABS.filter((tab) => tab.sidebar !== false);

/** The Tools group, in this order, always in the same place (N1). */
export const TOOLS = [
  { id: "mirror", label: "How do I look?", Icon: MagicWand },
  { id: "colors", label: "My colours", Icon: Palette },
  { id: "declutter", label: "Declutter", Icon: Broom },
];

function Count({ id, value }) {
  if (!Number.isInteger(value)) return null;
  return (
    <SidebarMenuBadge id={id} className="text-muted-foreground">
      {value}
    </SidebarMenuBadge>
  );
}

/**
 * The desktop navigation (D1: from 861px; BottomNav below), as chosen in N1:
 * every page with its count, a Tools group below (How do I look?, My colours,
 * Declutter), and Settings at the bottom with its tabs as sub-entries (D2).
 * Collapses to an icon rail (D4) with
 * the trigger, the rail or Ctrl/Cmd+B; the counts and the group label hide
 * there and each entry keeps its tooltip.
 *
 * Pages stay available during archive maintenance, Settings included; the
 * tools open archive surfaces, so App marks them `disabled` until the archive
 * is ready.
 *
 * @param {object} props
 * @param {string} props.view                     One of PAGES' ids.
 * @param {(view: string) => void} props.onSelectView
 * @param {Record<string, number|undefined>} [props.counts]  By page id; absent = not drawn.
 * @param {{id: string, hint?: string, count?: number, disabled?: boolean, onOpen: (event) => void}[]} [props.tools]
 *   The tools App can open, in any order; TOOLS gives order, label and icon.
 * @param {object|null} props.aiSetup              For the Gemini T/P badge.
 * @param {"ai"|"local"|"appearance"|null} props.settingsTab  The open tab, null when closed.
 * @param {(tab: "ai"|"local") => void} props.onOpenSettings
 */
export function AppSidebar({ view, onSelectView, counts = {}, tools = [], aiSetup, settingsTab = null, onOpenSettings }) {
  const badge = aiModeBadge(aiSetup);
  const shownTools = TOOLS.map((tool) => {
    const state = tools.find((entry) => entry.id === tool.id);
    return state && { ...tool, ...state };
  }).filter(Boolean);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="items-end group-data-[collapsible=icon]:items-center">
        <SidebarTrigger />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Pages">
              <SidebarMenu>
                {PAGES.map(({ id, label, Icon }) => (
                  <SidebarMenuItem key={id}>
                    <SidebarMenuButton
                      isActive={view === id}
                      aria-current={view === id ? "page" : undefined}
                      aria-describedby={Number.isInteger(counts[id]) ? `sidebar-count-${id}` : undefined}
                      tooltip={label}
                      onClick={() => onSelectView(id)}
                    >
                      <Icon weight={view === id ? "fill" : "regular"} aria-hidden="true" />
                      <span>{label}</span>
                    </SidebarMenuButton>
                    <Count id={`sidebar-count-${id}`} value={counts[id]} />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>

        {shownTools.length > 0 && (
          <SidebarGroup role="group" aria-labelledby="sidebar-tools-label">
            <SidebarGroupLabel id="sidebar-tools-label" className="text-[11px] tracking-[.08em] uppercase">Tools</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {shownTools.map(({ id, label, Icon, hint, count, disabled, onOpen }) => (
                  <SidebarMenuItem key={id}>
                    <SidebarMenuButton
                      tooltip={label}
                      title={hint}
                      disabled={disabled}
                      aria-haspopup="dialog"
                      aria-describedby={count ? `sidebar-count-${id}` : undefined}
                      data-tool={id}
                      onClick={(event) => onOpen(event.currentTarget)}
                    >
                      <Icon aria-hidden="true" />
                      <span>{label}</span>
                    </SidebarMenuButton>
                    {!!count && <Count id={`sidebar-count-${id}`} value={count} />}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            {/* Opens the AI tab, as the gear did. */}
            <SidebarMenuButton tooltip="Settings" onClick={() => onOpenSettings("ai")}>
              <span className="relative inline-flex shrink-0">
                <Gear aria-hidden="true" />
                {/* Drawn on the icon, not as a SidebarMenuBadge, so the collapsed
                    rail keeps it. Informational only, like the gear's. */}
                {badge && (
                  <span
                    className={cn(
                      "absolute -right-2 -bottom-2 grid size-[15px] place-items-center rounded-full border border-sidebar text-[8px] leading-none font-semibold text-background",
                      badge.warning ? "bg-destructive" : "bg-muted-foreground",
                    )}
                    aria-hidden="true"
                    title={badge.title}
                  >
                    {badge.letter}
                  </span>
                )}
              </span>
              <span>Settings</span>
            </SidebarMenuButton>
            <SidebarMenuSub>
              {SIDEBAR_TABS.map((tab) => (
                <SidebarMenuSubItem key={tab.id}>
                  <SidebarMenuSubButton
                    render={<button type="button" />}
                    className="w-full"
                    isActive={settingsTab === tab.id}
                    onClick={() => onOpenSettings(tab.id)}
                  >
                    <span>{tab.label}</span>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
            </SidebarMenuSub>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
