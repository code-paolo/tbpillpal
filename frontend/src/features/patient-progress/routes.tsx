import React from "react";
import { RouteObject } from "react-router-dom";
import PatientProgressPage from "./pages/patient-progress-page";

export const patientProgressRoutes: RouteObject[] = [
  {
    path: "/dashboard/patient-progress/:patientId",
    element: <PatientProgressPage />,
  },
  {
    path: "/dashboard/patient-progress",
    element: <PatientProgressPage />,
  },
];
