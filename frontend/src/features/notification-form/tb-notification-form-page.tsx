import React from "react";
import { TbNotificationForm } from "./components/tb-notification-form";

export function TbNotificationFormPage() {
  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      <div className="bg-white border-b">
        <div className="container mx-auto py-6 px-4">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
            TB Notification Form
          </h1>
          <p className="mt-2 text-gray-600">
            Complete this form to notify the National TB Program of a TB case
          </p>
        </div>
      </div>

      <div className="container mx-auto py-8 px-4">
        <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
          <TbNotificationForm />
        </div>
      </div>
    </div>
  );
}
