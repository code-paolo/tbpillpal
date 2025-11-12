import { useState } from "react";

import { UserManagementPage } from "../user/pages/user-management-page";
import { FacilityManagement } from "./components/facility-management";
import { UserFacilityAssignment } from "./components/user-facility-assignment";

import { Users, Building2, Plus, UserCog, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function AdminPage() {
  const [activeTab, setActiveTab] = useState("users");

  // Tab definitions with icons, labels and descriptions
  const tabs = [
    {
      id: "users",
      label: "User Management",
      icon: <Users className="h-5 w-5" />,
      description: "Create and manage system users and their permissions",
    },
    {
      id: "facilities",
      label: "Facility Management",
      icon: <Building2 className="h-5 w-5" />,
      description: "Manage healthcare facilities and their information",
    },
    {
      id: "healthcare-workers",
      label: "Facility Assignment",
      icon: <UserCog className="h-5 w-5" />,
      description: "Assign users to healthcare facilities",
    },
  ];

  return (
    <div className="w-full max-w-none py-6 px-2 md:px-4">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold">System Administration</h1>
          <p className="text-muted-foreground">
            Manage users, facilities, and assignments for the TB Treatment
            Companion
          </p>
        </div>

        {/* Modern tab navigation with indicator line */}
        <div className="relative">
          <div className="flex w-full overflow-x-auto pb-3 no-scrollbar">
            <div className="flex w-full">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex items-center gap-2 px-4 py-2 text-sm font-medium  min-w-[150px] transition-all duration-200",
                    activeTab === tab.id
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground"
                  )}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Active tab description */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 sm:gap-0">
          <p className="text-sm text-muted-foreground">
            {tabs.find((tab) => tab.id === activeTab)?.description}
          </p>
        </div>

        {/* Tab content area with card styling */}
        <Card className=" shadow-sm">
          <CardContent className="p-6">
            {activeTab === "users" && (
              <div className="-m-6">
                <UserManagementPage />
              </div>
            )}

            {activeTab === "facilities" && <FacilityManagement />}

            {activeTab === "healthcare-workers" && (
              <UserFacilityAssignment
                onSuccess={() => {
                  newToast({
                    title: "Success",
                    description: "User assigned to facility successfully",
                  });
                }}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
