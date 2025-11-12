import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronRight,
  LogOut,
  Settings,
  User,
  ChevronDown,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
} from "@/components/ui/sidebar";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

import { useAuth } from "@/hooks/use-auth";
import {
  navLinks,
  navGroups,
  isActiveLink,
  NavLink,
} from "@/constants/navigation";
import { cn } from "@/lib/utils";
import { useUnreadNotificationCount } from "@/features/notifications/notification-service";

// Filter links based on user role
const useFilteredNavLinks = () => {
  const { user } = useAuth();

  return React.useMemo(() => {
    return navLinks.filter((link) => {
      if (
        link.requiresRole &&
        (!user?.userType || !link.requiresRole.includes(user.userType))
      ) {
        return false;
      }
      return true;
    });
  }, [user?.userType]);
};

// Group navigation links
const useGroupedNavLinks = () => {
  const filteredNavLinks = useFilteredNavLinks();

  return React.useMemo(() => {
    const groups: Record<string, NavLink[]> = {};

    Object.values(navGroups).forEach((group) => {
      const linksInGroup = filteredNavLinks.filter(
        (link) => link.group === group
      );
      if (linksInGroup.length > 0) {
        groups[group] = linksInGroup;
      }
    });

    return groups;
  }, [filteredNavLinks]);
};

export function AppSidebar() {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const groupedNavLinks = useGroupedNavLinks();
  const { unreadCount } = useUnreadNotificationCount();

  const handleLogout = async () => {
    try {
      await signOut();
      navigate("/login");
    } catch (error) {
      console.error("Error during logout:", error);
    }
  };

  // Helper function to get initials from user name
  const getUserInitials = () => {
    if (!user?.displayName) return "U";
    const nameParts = user.displayName.split(" ");
    return nameParts
      .map((part) => part[0] || "")
      .join("")
      .toUpperCase();
  };

  // Helper function to format user type to PascalCase
  const formatUserType = (userType?: string) => {
    if (!userType) return "User Role";
    return userType
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");
  };

  // Helper function to get text size class based on text length
  const getTextSizeClass = (text: string) => {
    const length = text.length;
    if (length > 20) return "text-xs"; // Very long text
    if (length > 15) return "text-sm"; // Long text
    return "text-sm"; // Normal text
  };

  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link to="/dashboard">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg  text-primary-foreground">
                  <img
                    src="https://firebasestorage.googleapis.com/v0/b/pillpal2nd-a1hmj9.firebasestorage.app/o/assets%2Fpilly_logo.png?alt=media&token=1d1971d5-f7ac-49a2-8e6f-16e54c5d60ea"
                    alt="TBPillPal Logo"
                    className=""
                  />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">
                    TB&nbsp;PillPal
                  </span>
                  <span className=" text-[9px]">
                    Your Tuberculosis Treatment Companion
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {Object.entries(groupedNavLinks).map(([groupName, links]) => (
          <SidebarGroup key={groupName}>
            <SidebarGroupLabel>{groupName}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {links.map((link) => {
                  const hasChildren = link.children && link.children.length > 0;
                  const isActive = isActiveLink(location.pathname, link.path);
                  const isAnyChildActive =
                    hasChildren &&
                    link.children?.some((child) =>
                      isActiveLink(location.pathname, child.path)
                    );

                  if (hasChildren) {
                    return (
                      <Collapsible
                        key={link.path}
                        asChild
                        defaultOpen={isActive || isAnyChildActive}
                        className="group/collapsible"
                      >
                        <SidebarMenuItem>
                          <CollapsibleTrigger asChild>
                            <SidebarMenuButton
                              tooltip={link.label}
                              isActive={isActive || isAnyChildActive}
                            >
                              <link.icon />
                              <span className={getTextSizeClass(link.label)}>
                                {link.label}
                              </span>
                              <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                            </SidebarMenuButton>
                          </CollapsibleTrigger>
                          <CollapsibleContent>
                            <SidebarMenuSub>
                              {link.children?.map((subLink) => (
                                <SidebarMenuSubItem key={subLink.path}>
                                  <SidebarMenuSubButton
                                    asChild
                                    isActive={isActiveLink(
                                      location.pathname,
                                      subLink.path
                                    )}
                                  >
                                    <Link to={subLink.path}>
                                      <subLink.icon />
                                      <span
                                        className={getTextSizeClass(
                                          subLink.label
                                        )}
                                      >
                                        {subLink.label}
                                      </span>
                                    </Link>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              ))}
                            </SidebarMenuSub>
                          </CollapsibleContent>
                        </SidebarMenuItem>
                      </Collapsible>
                    );
                  }

                  return (
                    <SidebarMenuItem key={link.path}>
                      <SidebarMenuButton
                        asChild
                        tooltip={link.label}
                        isActive={isActive}
                      >
                        <Link to={link.path}>
                          <link.icon />
                          <span className={getTextSizeClass(link.label)}>
                            {link.label}
                          </span>
                          {link.label === "Notifications" &&
                            unreadCount > 0 && (
                              <Badge
                                variant="destructive"
                                className="ml-auto h-5 w-5 p-0 text-xs"
                              >
                                {unreadCount > 9 ? "9+" : unreadCount}
                              </Badge>
                            )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg">
                  <Avatar className="h-8 w-8 rounded-lg">
                    <AvatarFallback className="rounded-lg">
                      {getUserInitials()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">
                      {user?.displayName || "Current User"}
                    </span>
                    <span className="truncate text-xs">
                      {formatUserType(user?.userType)}
                    </span>
                  </div>
                  <ChevronDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-56"
                side="bottom"
                align="end"
                sideOffset={4}
              >
                <DropdownMenuLabel className="p-0 font-normal">
                  <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                    <Avatar className="h-8 w-8 rounded-lg">
                      <AvatarFallback className="rounded-lg">
                        {getUserInitials()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-semibold">
                        {user?.displayName || "Current User"}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {formatUserType(user?.userType)} • {user?.email || ""}
                      </span>
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => navigate("/dashboard/user/profile")}
                >
                  <User />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => navigate("/dashboard/user/settings")}
                >
                  <Settings />
                  Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout}>
                  <LogOut />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
