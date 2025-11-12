import { Link, useLocation } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";
import { NavLink, isActiveLink } from "../../constants/navigation";

interface NavItemProps {
  navLink: NavLink;
  active: boolean;
  isOpen?: boolean;
  onClick?: () => void;
  isCollapsed?: boolean;
}

export const NavItem = ({
  navLink,
  active,
  isOpen = false,
  onClick,
  isCollapsed = false,
}: NavItemProps) => {
  const location = useLocation();
  const hasChildren = navLink.children && navLink.children.length > 0;
  const Icon = navLink.icon;

  // Handle clicks on navigation items
  const handleNavClick = (e: React.MouseEvent) => {
    if (hasChildren) {
      e.preventDefault();
      onClick?.();
    }
  };

  return (
    <div className="relative">
      <Link
        to={hasChildren ? "#" : navLink.path}
        className={cn(
          "flex items-center rounded-md px-3 py-2 text-sm font-medium",
          active
            ? "bg-muted text-foreground"
            : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
          hasChildren && isOpen && "bg-muted text-foreground",
          isCollapsed && "justify-center px-2"
        )}
        onClick={handleNavClick}
      >
        {active && (
          <div className="absolute left-0 top-0 w-1 h-full bg-muted-foreground rounded-r-full" />
        )}
        <div className={cn("relative", !isCollapsed && "mr-2")}>
          <Icon className={cn("h-5 w-5", isCollapsed && "h-6 w-6")} />
          {isCollapsed && hasChildren && (
            <div className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-muted-foreground" />
          )}
        </div>
        {!isCollapsed && (
          <>
            <span className="flex-1 truncate">{navLink.label}</span>
            {hasChildren && (
              <ChevronDown
                className={cn(
                  "h-4 w-4 transition-transform",
                  isOpen && "rotate-180"
                )}
              />
            )}
          </>
        )}
      </Link>
      {hasChildren && isOpen && !isCollapsed && (
        <div className="mt-1 ml-4 pl-2 border-l border-muted space-y-1 rounded-r-md py-2">
          <div className="text-xs text-muted-foreground font-medium mb-2 px-1">
            {navLink.label} Options
          </div>
          {navLink.children?.map((childLink, index) => {
            const isChildActive = isActiveLink(
              location.pathname,
              childLink.path
            );
            const ChildIcon = childLink.icon;

            return (
              <Link
                key={index}
                to={childLink.path}
                className={cn(
                  "flex items-center py-2 px-1 text-sm font-medium rounded-md",
                  isChildActive
                    ? "text-foreground bg-white/50 "
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                )}
              >
                {isChildActive && (
                  <div className="absolute left-0 w-1 h-4 bg-muted-foreground rounded-full -translate-x-3" />
                )}
                <div>
                  {ChildIcon ? (
                    <ChildIcon className="h-4 w-4 mr-2" />
                  ) : (
                    <div
                      className={cn(
                        "h-1.5 w-1.5 rounded-full mr-2 ml-1",
                        isChildActive ? "bg-white/50" : "bg-muted-foreground/50"
                      )}
                    />
                  )}
                </div>
                <span className="flex-1 truncate">{childLink.label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
