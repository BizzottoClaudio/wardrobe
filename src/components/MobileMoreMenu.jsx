import { useEffect, useRef } from "react";
import { DotsThree, Gear } from "@phosphor-icons/react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/**
 * The "⋯" of the phone's title row (N2): the tools (How do I look?, My colours,
 * Declutter with its count) and Settings, which on desktop are the sidebar's.
 * Each tool item carries `data-tool`, as the sidebar's buttons do.
 *
 * @param {object} props
 * @param {Array<{id: string, label: string, icon: import("react").ReactNode, count?: number, detail?: string, disabled?: boolean, onOpen: (from?: HTMLElement) => void}>} props.tools
 * @param {() => void} props.onSettings
 * @param {import("react").ReactNode} [props.badge]  The AI mode badge, on the button and on Settings.
 * @param {boolean} [props.defaultOpen]  Opens at once: pressed before this code had arrived.
 * @param {boolean} [props.focusTrigger]  The placeholder button had the focus: keep it here.
 */
export function MobileMoreMenu({ tools = [], onSettings, badge, defaultOpen = false, focusTrigger = false }) {
  const triggerRef = useRef(null);
  useEffect(() => { if (focusTrigger) triggerRef.current?.focus(); }, [focusTrigger]);
  return (
    <DropdownMenu defaultOpen={defaultOpen}>
      <DropdownMenuTrigger
        ref={triggerRef}
        render={<button type="button" className="mobile-more" aria-label="More: tools and settings" />}
      >
        <DotsThree size={22} weight="bold" aria-hidden="true" />
        {badge}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="mobile-more__menu w-auto min-w-60 max-w-[calc(100vw-2*var(--page-x))]">
        {!!tools.length && (
          <DropdownMenuGroup>
            <DropdownMenuLabel>Tools</DropdownMenuLabel>
            {tools.map((tool) => (
              <DropdownMenuItem
                key={tool.id}
                data-tool={tool.id}
                disabled={tool.disabled}
                className="mobile-more__item"
                // The trigger, not the item: the item is gone once the menu closes,
                // and Mirror grows its panel out of the element it is given.
                onClick={() => tool.onOpen(triggerRef.current)}
              >
                <span className="mobile-more__icon" aria-hidden="true">{tool.icon}</span>
                <span className="mobile-more__text">
                  <span className="mobile-more__label">{tool.label}</span>
                  {tool.detail && <span className="mobile-more__detail">{tool.detail}</span>}
                </span>
                {!!tool.count && (
                  <span className="mobile-more__count">
                    <span aria-hidden="true">{tool.count}</span>
                    <span className="sr-only">, {tool.count} to review</span>
                  </span>
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        )}
        {!!tools.length && <DropdownMenuSeparator />}
        <DropdownMenuItem className="mobile-more__item" onClick={onSettings}>
          <span className="mobile-more__icon" aria-hidden="true"><Gear size={18} /></span>
          <span className="mobile-more__text"><span className="mobile-more__label">Settings</span></span>
          {badge && <span className="mobile-more__badge">{badge}</span>}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

