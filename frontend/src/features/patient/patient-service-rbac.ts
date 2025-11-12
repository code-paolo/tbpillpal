/**
 * Role-Based Access Control wrapper for the patient service
 * This service wraps the patient service to enforce role-based access control
 */

import {
  getPatients,
  getPatientById,
  createPatient,
  updatePatient,
  deletePatient,
  searchPatients,
} from "./patient-service";
import { PatientFormData } from "./patient-schema";
import {
  roleAccessControlService,
  UserRole,
} from "../auth/role-access-control";
import { db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { collection, getDocs, DocumentReference } from "firebase/firestore";
import { Patient } from "./patient-schema";
import { COLLECTIONS } from "@/lib/constants/collections";

// Check if the current user has permission to access a patient
const hasPermissionToAccessPatient = async (
  userId: string,
  userRole: UserRole,
  patientId: string
): Promise<boolean> => {
  // Admin can access any patient
  if (userRole === "admin") return true;

  // Healthcare workers can access all patients
  if (userRole === "healthcare_worker") return true;

  // Patients can only access their own data
  if (userRole === "patient") {
    try {
      const patientDoc = await getDoc(doc(db, "patients", patientId));
      if (!patientDoc.exists()) return false;

      const patientData = patientDoc.data();
      const userRef = patientData.user_ref;

      // Check if the userRef matches the current user's ID
      return (
        userRef &&
        ((typeof userRef === "string" && userRef === userId) ||
          (userRef.id && userRef.id === userId))
      );
    } catch (error) {
      console.error("Error checking patient ownership:", error);
      return false;
    }
  }

  return false;
};

// Wrapper for getPatients with role-based access control
export const getPatientsWithRBAC = async (
  userId: string,
  userRole: UserRole
): Promise<any[]> => {
  console.log(
    "[patientServiceRBAC.getPatientsWithRBAC] Called with userId:",
    userId,
    "role:",
    userRole
  );

  const hasPermission = roleAccessControlService.hasPermission(
    userRole,
    "patient",
    "list"
  );
  if (!hasPermission) {
    console.warn(
      "[patientServiceRBAC.getPatientsWithRBAC] Permission denied for listing patients. UserId:",
      userId,
      "Role:",
      userRole
    );
    throw new Error("You do not have permission to list patients");
  }

  try {
    if (userRole === "patient") {
      // For patient role, getPatientById likely needs to also fetch user details if not already doing so.
      // Assuming getPatientById handles its own user data fetching for now.
      const patientData = await getPatientById(userId);
      console.log(
        "[patientServiceRBAC.getPatientsWithRBAC] Returning for patient role:",
        JSON.stringify(patientData, null, 2)
      );
      return patientData ? [patientData] : [];
    }

    // For admin and healthcare workers, fetch all patients and their related user data
    const patientsCollection = collection(db, COLLECTIONS.PATIENTS);
    const patientsSnapshot = await getDocs(patientsCollection);

    const patientDataPromises = patientsSnapshot.docs.map(
      async (patientDoc) => {
        const patient = {
          id: patientDoc.id,
          ...(patientDoc.data() as Omit<Patient, "id">),
        };
        const userRef = patientDoc.data().user_ref as
          | DocumentReference
          | undefined;

        if (userRef) {
          try {
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
              const userData = userSnap.data();
              // Merge user data into the patient object
              return {
                ...patient,
                first_name: userData.first_name || patient.first_name, // Fallback to patient's own field if any
                middle_name: userData.middle_name || patient.middle_name,
                last_name: userData.last_name || patient.last_name,
                suffix: userData.suffix || patient.suffix,
                contact_number:
                  userData.contact_number || patient.contact_number,
                email_address: userData.email_address || patient.email_address,
                // Adding address fields from user data
                house_no: userData.house_no || patient.house_no,
                street: userData.street || patient.street,
                barangay: userData.barangay || patient.barangay,
                city: userData.city || patient.city,
                province: userData.province || patient.province,
                // sex and birth_date might also come from users table as per schema
                sex: userData.sex || patient.sex,
                birth_date: userData.birth_date || patient.birth_date,
              };
            }
          } catch (userError) {
            console.error(
              `Error fetching user data for patient ${patient.id} with user_ref ${userRef.path}:`,
              userError
            );
          }
        }
        // Return patient data even if user_ref is missing or user fetch fails
        return patient;
      }
    );

    const enrichedPatients = await Promise.all(patientDataPromises);

    console.log(
      "[patientServiceRBAC.getPatientsWithRBAC] Returning for admin/healthcare_worker role (enriched with address):",
      JSON.stringify(enrichedPatients, null, 2)
    );
    return enrichedPatients;
  } catch (error) {
    console.error(
      "[patientServiceRBAC.getPatientsWithRBAC] Error fetching patients:",
      error
    );
    throw error;
  }
};

// Wrapper for getPatientById with role-based access control
export const getPatientByIdWithRBAC = async (
  userId: string,
  userRole: UserRole,
  patientId: string
): Promise<any> => {
  // Check if user has permission to view this patient
  const hasViewPermission = roleAccessControlService.hasPermission(
    userRole,
    "patient",
    "view"
  );

  if (!hasViewPermission) {
    throw new Error("You do not have permission to view patient details");
  }

  // Check if user has permission to access this specific patient
  const canAccessPatient = await hasPermissionToAccessPatient(
    userId,
    userRole,
    patientId
  );

  if (!canAccessPatient) {
    throw new Error("You do not have permission to view this patient");
  }

  try {
    return await getPatientById(patientId);
  } catch (error) {
    console.error("Error fetching patient with RBAC:", error);
    throw error;
  }
};

// Wrapper for createPatient with role-based access control
export const createPatientWithRBAC = async (
  userId: string,
  userRole: UserRole,
  patientData: PatientFormData
): Promise<string> => {
  // Check if user has permission to create patients
  const hasCreatePermission = roleAccessControlService.hasPermission(
    userRole,
    "patient",
    "create"
  );

  if (!hasCreatePermission) {
    throw new Error("You do not have permission to create patients");
  }

  try {
    return await createPatient(patientData);
  } catch (error) {
    console.error("Error creating patient with RBAC:", error);
    throw error;
  }
};

// Wrapper for updatePatient with role-based access control
export const updatePatientWithRBAC = async (
  userId: string,
  userRole: UserRole,
  patientId: string,
  patientData: Partial<PatientFormData>
): Promise<void> => {
  // Check if user has permission to update patients
  const hasUpdatePermission = roleAccessControlService.hasPermission(
    userRole,
    "patient",
    "update"
  );

  if (!hasUpdatePermission) {
    throw new Error("You do not have permission to update patients");
  }

  // Check if user has permission to access this specific patient
  const canAccessPatient = await hasPermissionToAccessPatient(
    userId,
    userRole,
    patientId
  );

  if (!canAccessPatient) {
    throw new Error("You do not have permission to update this patient");
  }

  try {
    return await updatePatient(patientId, patientData);
  } catch (error) {
    console.error("Error updating patient with RBAC:", error);
    throw error;
  }
};

// Wrapper for deletePatient with role-based access control
export const deletePatientWithRBAC = async (
  userId: string,
  userRole: UserRole,
  patientId: string
): Promise<void> => {
  // Only admins can delete patients
  const hasDeletePermission = roleAccessControlService.hasPermission(
    userRole,
    "patient",
    "delete"
  );

  if (!hasDeletePermission) {
    throw new Error("You do not have permission to delete patients");
  }

  try {
    return await deletePatient(patientId);
  } catch (error) {
    console.error("Error deleting patient with RBAC:", error);
    throw error;
  }
};

// Wrapper for searchPatients with role-based access control
export const searchPatientsWithRBAC = async (
  userId: string,
  userRole: UserRole,
  searchTerm: string
): Promise<any[]> => {
  // Check if user has permission to list patients
  const hasListPermission = roleAccessControlService.hasPermission(
    userRole,
    "patient",
    "list"
  );

  if (!hasListPermission) {
    throw new Error("You do not have permission to search patients");
  }

  try {
    // For patients, they can only search their own data
    if (userRole === "patient") {
      const patientData = await getPatientById(userId);

      // Simple search in the patient's own data
      if (patientData) {
        const matchesSearchTerm =
          patientData.first_name
            ?.toLowerCase()
            .includes(searchTerm.toLowerCase()) ||
          patientData.last_name
            ?.toLowerCase()
            .includes(searchTerm.toLowerCase()) ||
          patientData.tb_code?.toLowerCase().includes(searchTerm.toLowerCase());

        return matchesSearchTerm ? [patientData] : [];
      }

      return [];
    }

    // For admin and healthcare workers, perform normal search
    return await searchPatients(searchTerm);
  } catch (error) {
    console.error("Error searching patients with RBAC:", error);
    throw error;
  }
};

// Export the RBAC-wrapped functions
export const patientServiceRBAC = {
  getPatients: getPatientsWithRBAC,
  getPatientById: getPatientByIdWithRBAC,
  createPatient: createPatientWithRBAC,
  updatePatient: updatePatientWithRBAC,
  deletePatient: deletePatientWithRBAC,
  searchPatients: searchPatientsWithRBAC,
};
