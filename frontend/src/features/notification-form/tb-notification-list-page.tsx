import React from "react";
import { TbNotificationList } from "./components/tb-notification-list";

export function TbNotificationListPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            TB Notification Forms
          </h1>
          <p className="text-muted-foreground">
            Manage TB case notifications for the National TB Program
          </p>
        </div>
      </div>

      <TbNotificationList />
    </div>
  );
}
