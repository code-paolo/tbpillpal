// Define user roles for the application
export type UserRole = "admin" | "healthcare_worker" | "patient";

// Resource types that can be accessed
export type Resource =
  | "patient"
  | "treatment_plan"
  | "lab_result"
  | "medication_intakes"
  | "dots_session"
  | "monthly_checkup"
  | "adverse_reaction"
  | "notification"
  | "reminder"
  | "healthcare_worker"
  | "facility"
  | "admin";

// Actions that can be performed on resources
export type Action = "view" | "create" | "update" | "delete" | "list";
