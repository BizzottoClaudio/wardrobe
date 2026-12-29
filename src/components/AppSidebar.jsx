import { Gear } from "@phosphor-icons/react";
import { cn } from "cn";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { VIEWS } from "./BottomNav.jsx";
import { aiModeBadge } from "./AiModeBadge.jsx";
import { SETTINGS_TABS } from "../settings-modal.jsx";
import { OVERVIEW_SECTIONS } from "../overview-sections.js";

/** Appearance is chosen in the Settings window only (`sidebar: false`). */
const SIDEBAR_TABS = SETTINGS_TABS.filter((tab) => tab.sidebar !== false);

/**
 * The desktop navigation (D1: from 861px; BottomNav below). The three
 * destinations, Overview with its sections as sub-entries, and Settings at the
 * bottom with its tabs as sub-entries (D2).
 * Collapses to an icon rail (D4) with the trigger, the rail or Ctrl/Cmd+B.
 *
 * Navigation only: no archive action lives here, so every entry stays
 * available during archive maintenance, Settings included.
 *
 * @param {object} props
 * @param {"wardrobe"|"overview"|"inspo"} props.view
 * @param {(view: string) => void} props.onSelectView
 * @param {"outfits"|"sheets"|"pieces"} props.overviewSection
 * @param {(section: string) => void} props.onSelectOverviewSection  Also switches to Overview.
 * @param {object|null} props.aiSetup              For the Gemini T/P badge.
 * @param {"ai"|"archive"|"local"|"appearance"|null} props.settingsTab  The open tab, null when closed.
 * @param {(tab: "ai"|"archive"|"local") => void} props.onOpenSettings
 */
export function AppSidebar({ view, onSelectView, overviewSection, onSelectOverviewSection, aiSetup, settingsTab, onOpenSettings }) {
  const badge = aiModeBadge(aiSetup);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="items-end group-data-[collapsible=icon]:items-center">
        <SidebarTrigger />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Switch between wardrobe, overview, and inspo">
              <SidebarMenu>
                {VIEWS.map(({ id, label, Icon }) => (
                  <SidebarMenuItem key={id}>
                    <SidebarMenuButton
                      isActive={view === id}
                      aria-current={view === id ? "page" : undefined}
                      aria-pressed={view === id}
                      tooltip={label}
                      onClick={() => onSelectView(id)}
                    >
                      <Icon weight={view === id ? "fill" : "regular"} aria-hidden="true" />
                      <span>{label}</span>
                    </SidebarMenuButton>
                    {id === "overview" && (
                      <SidebarMenuSub>
                        {OVERVIEW_SECTIONS.map((section) => {
                          const active = view === "overview" && overviewSection === section.id;
                          return (
                            <SidebarMenuSubItem key={section.id}>
                              <SidebarMenuSubButton
                                render={<button type="button" />}
                                className="w-full"
                                isActive={active}
                                aria-current={active ? "true" : undefined}
                                onClick={() => onSelectOverviewSection(section.id)}
                              >
                                <span>{section.label}</span>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          );
                        })}
                      </SidebarMenuSub>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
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
