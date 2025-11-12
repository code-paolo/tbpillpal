import { Button } from "@/components/ui/button";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { NavItem } from "./nav-item";
import { isActiveLink } from "@/constants/navigation";
import { useLocation } from "react-router-dom";

// Extended NavLink type with match quality properties
export interface NavLink {
  path: string;
  label: string;
  icon: React.ComponentType;
  children?: NavLink[];
  group?: string;
  requiresRole?: string[];
  matchQuality?: "exact" | "high" | "medium" | "low";
  matchIndex?: number;
}

interface NavigationGroupProps {
  groupName: string;
  links: NavLink[];
  openSubMenus?: Record<string, boolean>;
  openGroups: Record<string, boolean>;
  toggleGroup: (groupName: string) => void;
  handleNavItemClick: (link: NavLink) => void;
  getGroupIcon: (groupName: string) => JSX.Element;
}

export function NavigationGroup({
  groupName,
  links,
  openSubMenus,
  openGroups,
  toggleGroup,
  handleNavItemClick,
  getGroupIcon,
}: NavigationGroupProps) {
  const location = useLocation();
  const isOpen = openGroups[groupName] || false;
  const groupIcon = getGroupIcon(groupName);

  // Use props for openSubMenus if provided, otherwise use empty object
  const subMenusState = openSubMenus || {};

  // Check if any link in this group is active
  const isAnyChildActive = links.some(
    (link) =>
      isActiveLink(location.pathname, link.path) ||
      (link.children &&
        link.children.some((child) =>
          isActiveLink(location.pathname, child.path)
        ))
  );

  return (
    <div>
      <div
        className={cn(
          "flex items-center justify-between",
          isAnyChildActive && "border-l-2  pl-[10px]"
        )}
      >
        <div className="flex items-center gap-2">
          <div className="h-5 w-5 rounded-sm flex items-center justify-center bg-muted/40">
            {groupIcon}
          </div>
          <h4 className="text-xs font-medium uppercase text-muted-foreground">
            {groupName}
          </h4>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "h-5 w-5 transition-colors",
            isOpen ? "text-primary" : "text-muted-foreground"
          )}
          onClick={() => toggleGroup(groupName)}
        >
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform duration-200",
              isOpen ? "rotate-180" : ""
            )}
          />
        </Button>
      </div>

      <div
        className={cn(
          "space-y-1 pl-3 transition-all duration-200 overflow-hidden",
          isOpen ? "max-h-[800px] opacity-100" : "max-h-0 opacity-0"
        )}
      >
        {links.map((link, index) => {
          // Use the path's last segment or fallback to label if path is problematic
          const submenuKey =
            link.path.split("/").pop() ||
            link.label.toLowerCase().replace(/\s+/g, "_");
          const isSubmenuOpen = subMenusState[submenuKey] || false;

          return (
            <NavItem
              key={index}
              navLink={link}
              active={isActiveLink(location.pathname, link.path)}
              isOpen={isSubmenuOpen}
              onClick={() => handleNavItemClick(link)}
            />
          );
        })}
      </div>
    </div>
  );
}
