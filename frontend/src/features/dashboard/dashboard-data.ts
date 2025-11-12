import React from "react";
import {
  Users,
  ClipboardList,
  Calendar,
  Pill as PillIcon,
  Stethoscope,
  Bell,
  FileText,
  Award,
  TestTube,
} from "lucide-react";
import { FeatureCardType } from "./types";

// Define feature cards
export const FEATURE_CARDS: FeatureCardType[] = [
  {
    key: "patients",
    icon: () =>
      React.createElement(Users, { className: "h-6 w-6 text-primary" }),
    title: "Patients",
    description:
      "Manage all patient records, add new patients, and view details.",
    path: "/dashboard/patients",
    roles: ["admin", "healthcare_worker"],
  },
  {
    key: "treatment-plans",
    icon: () =>
      React.createElement(ClipboardList, { className: "h-6 w-6 text-primary" }),
    title: "Treatment Plans",
    description: "Create and manage treatment plans for patients.",
    path: "/dashboard/treatment-plans",
    roles: ["admin", "healthcare_worker"],
  },
  {
    key: "medication",
    icon: () =>
      React.createElement(PillIcon, { className: "h-6 w-6 text-primary" }),
    title: "Medication",
    description: "Record medication intake and manage adherence.",
    path: "/dashboard/medication-intake",
    roles: ["admin", "healthcare_worker"],
  },
  {
    key: "checkups",
    icon: () =>
      React.createElement(Calendar, { className: "h-6 w-6 text-primary" }),
    title: "Checkups",
    description: "Schedule and manage monthly checkups.",
    path: "/dashboard/monthly-checkups",
    roles: ["admin", "healthcare_worker"],
  },
  {
    key: "lab-results",
    icon: () =>
      React.createElement(TestTube, { className: "h-6 w-6 text-primary" }),
    title: "Lab Results",
    description: "Record and view diagnostic test results.",
    path: "/dashboard/lab-results",
    roles: ["admin", "healthcare_worker"],
  },
  {
    key: "screening",
    icon: () =>
      React.createElement(Stethoscope, { className: "h-6 w-6 text-primary" }),
    title: "Screening",
    description: "Conduct TB screening and record symptoms.",
    path: "/dashboard/screening",
    roles: ["admin", "healthcare_worker"],
  },
  {
    key: "notifications",
    icon: () =>
      React.createElement(Bell, { className: "h-6 w-6 text-primary" }),
    title: "Notifications",
    description: "View and manage system notifications and alerts.",
    path: "/dashboard/notifications",
    roles: ["admin", "healthcare_worker"],
  },
  {
    key: "admin",
    icon: () =>
      React.createElement(FileText, { className: "h-6 w-6 text-primary" }),
    title: "Admin",
    description: "Access administrative features and settings.",
    path: "/dashboard/admin",
    roles: ["admin"],
  },
  {
    key: "patient-timeline",
    icon: () =>
      React.createElement(Award, { className: "h-6 w-6 text-primary" }),
    title: "Patient Timeline",
    description: "View patient treatment history and timeline.",
    path: "/dashboard/patient-timeline",
    roles: ["admin", "healthcare_worker"],
  },
];
