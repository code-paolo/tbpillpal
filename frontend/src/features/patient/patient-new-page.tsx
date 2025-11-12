import React from "react";
import { PatientForm } from "./components/patient-form"; // Adjust path if needed
import { useNavigate } from "react-router-dom"; // Assuming you use React Router for navigation

export const PatientNewPage: React.FC = () => {
  const navigate = useNavigate();

  const handleSuccess = () => {
    console.log("Patient registration successful, navigating...");
    // Navigate to the patient list or details page after successful registration
    // Example: navigate("/patients"); or navigate to a success page
    navigate("/"); // Placeholder: navigate to home or a relevant patient list page
  };

  const handleCancel = () => {
    console.log("Patient registration cancelled, navigating...");
    // Navigate back or to a different page if cancelled
    navigate(-1); // Go back to the previous page
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950">
      {/* Optional: Add a page header or breadcrumbs here */}
      {/* 
      <header className="bg-white dark:bg-slate-900 shadow-sm sticky top-0 z-40">
        <div className="container mx-auto px-4 py-3">
          <h1 className="text-xl font-semibold text-slate-800 dark:text-slate-200">
            Register New Patient
          </h1>
        </div>
      </header> 
      */}

      <main className="py-8">
        <PatientForm onSuccess={handleSuccess} onCancel={handleCancel} />
      </main>

      {/* Optional: Add a page footer here */}
      {/* 
      <footer className="border-t border-slate-200 dark:border-slate-800 mt-auto">
        <div className="container mx-auto px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
          © {new Date().getFullYear()} TB Treatment Companion. All rights reserved.
        </div>
      </footer>
      */}
    </div>
  );
};
