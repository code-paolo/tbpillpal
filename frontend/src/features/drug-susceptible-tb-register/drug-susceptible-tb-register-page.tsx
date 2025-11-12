import React from "react";
import { DrugSusceptibleTbRegisterForm } from "./components/drug-susceptible-tb-register-form";

export function DrugSusceptibleTbRegisterPage() {
  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      <div className="bg-white border-b">
        <div className="container mx-auto py-6 px-4">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
            Drug-Susceptible TB Register Form
          </h1>
          <p className="mt-2 text-gray-600">
            Department of Health (DOH) Form 4A: TB Notification & Register Form
          </p>
        </div>
      </div>

      <div className="container mx-auto py-8 px-4">
        <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
          <DrugSusceptibleTbRegisterForm />
        </div>
      </div>
    </div>
  );
}
