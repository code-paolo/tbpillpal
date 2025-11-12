// Role-based Access Control Service for TB Treatment Companion
// This service provides utility functions to check permissions based on user role

import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

// User types
export type UserRole = "admin" | "healthcare_worker" | "patient";

// Resource and action types for permissions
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

export type Action = "view" | "create" | "update" | "delete" | "list";

// Resource types that refer to collections
export type ResourceType =
  | "patients"
  | "medication_intakes"
  | "treatment_plans"
  | "lab_results"
  | "dots_sessions"
  | "monthly_checkups"
  | "adverse_reactions"
  | "notifications"
  | "reminders"
  | "healthcare_workers"
  | "facilities"
  | "admins";

// Permission mapping by user role
const permissionMatrix: Record<UserRole, Record<Resource, Action[]>> = {
  admin: {
    patient: ["view", "create", "update", "delete", "list"],
    treatment_plan: ["view", "create", "update", "delete", "list"],
    lab_result: ["view", "create", "update", "delete", "list"],
    medication_intakes: ["view", "create", "update", "delete", "list"],
    dots_session: ["view", "create", "update", "delete", "list"],
    monthly_checkup: ["view", "create", "update", "delete", "list"],
    adverse_reaction: ["view", "create", "update", "delete", "list"],
    notification: ["view", "create", "update", "delete", "list"],
    reminder: ["view", "create", "update", "delete", "list"],
    healthcare_worker: ["view", "create", "update", "delete", "list"],
    facility: ["view", "create", "update", "delete", "list"],
    admin: ["view", "create", "update", "delete", "list"],
  },
  healthcare_worker: {
    patient: ["view", "create", "update", "list"],
    treatment_plan: ["view", "create", "update", "list"],
    lab_result: ["view", "create", "update", "list"],
    medication_intakes: ["view", "create", "update", "list"],
    dots_session: ["view", "create", "update", "list"],
    monthly_checkup: ["view", "create", "update", "list"],
    adverse_reaction: ["view", "create", "update", "list"],
    notification: ["view", "create", "update", "list"],
    reminder: ["view", "create", "update", "list"],
    healthcare_worker: ["view"],
    facility: ["view"],
    admin: [],
  },
  patient: {
    patient: ["view"], // Patients can only view their own data
    treatment_plan: ["view"], // Patients can only view their own treatment plans
    lab_result: ["view"], // Patients can only view their own lab results
    medication_intakes: ["view", "update"], // Patients can view and update their own medication intakes
    dots_session: ["view"], // Patients can view their own DOTS sessions
    monthly_checkup: ["view"], // Patients can view their own monthly checkups
    adverse_reaction: ["view", "create"], // Patients can report adverse reactions
    notification: ["view", "update"], // Patients can view and update (mark as read) notifications
    reminder: ["view", "update"], // Patients can view and update (mark as acknowledged) reminders
    healthcare_worker: [], // Patients cannot access healthcare worker data
    facility: ["view"], // Patients can view facility information only
    admin: [], // Patients cannot access admin data
  },
};

// Check if a user has permission to perform an action on a resource
export const hasPermission = (
  userRole: UserRole | undefined,
  resource: Resource,
  action: Action
): boolean => {
  if (!userRole) {
    console.warn("Checking permissions with undefined user role", {
      resource,
      action,
    });
    return false;
  }

  // Extra validation to ensure userRole is a valid type
  if (!permissionMatrix[userRole]) {
    console.error(`Invalid user role: ${userRole}`);
    // Default to lowest permissions (patient)
    return (permissionMatrix["patient"][resource] || []).includes(action);
  }

  const allowedActions = permissionMatrix[userRole][resource] || [];
  return allowedActions.includes(action);
};

// Check if a user owns a resource (for patient-specific resources)
export const isResourceOwner = async (
  userId: string | undefined,
  resourceType: Resource,
  resourceId: string
): Promise<boolean> => {
  if (!userId || !resourceId) return false;

  try {
    switch (resourceType) {
      case "patient": {
        // For patients, check if the user_ref matches the userId
        const patientDoc = await getDoc(doc(db, "patients", resourceId));
        if (!patientDoc.exists()) return false;

        const patientData = patientDoc.data();
        const userRef = patientData.user_ref;

        return (
          userRef &&
          ((typeof userRef === "string" && userRef === userId) ||
            (userRef.id && userRef.id === userId))
        );
      }

      // Add other resource ownership checks as needed
      default:
        return false;
    }
  } catch (error) {
    console.error(`Error checking resource ownership: ${error}`);
    return false;
  }
};

// Check if a user is authorized to access a resource
export const isAuthorized = async (
  userId: string | undefined,
  userRole: UserRole | undefined,
  resource: Resource,
  action: Action,
  resourceId?: string
): Promise<boolean> => {
  console.log(
    `Checking authorization for ${userRole} to ${action} ${resource}`,
    { resourceId }
  );

  // First check role-based permissions
  const hasRolePermission = hasPermission(userRole, resource, action);
  console.log(`Role permission check: ${hasRolePermission}`);

  if (!hasRolePermission) return false;

  // If user is admin or healthcare worker, they generally have access based on role
  if (userRole === "admin") return true;

  // For patients, check resource ownership for most resources
  if (userRole === "patient" && resourceId) {
    return await isResourceOwner(userId, resource, resourceId);
  }

  // Healthcare workers have access to all patients and other resources
  if (userRole === "healthcare_worker") {
    // Healthcare workers should always have access to patient list
    if (resource === "patient" && action === "list") {
      console.log("Healthcare worker accessing patient list - granted");
      return true;
    }

    // For specific patient resources, we would check if they're in the same facility
    // But for now, healthcare workers have access to all patients
    return true;
  }

  return false;
};

// Custom hook for checking authorization in components
export const roleAccessControlService = {
  hasPermission,
  isResourceOwner,
  isAuthorized,
};
