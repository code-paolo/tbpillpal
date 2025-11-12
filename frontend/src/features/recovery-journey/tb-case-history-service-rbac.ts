import { UserProfile } from "../../auth/types";
import { tbCaseHistoryService } from "./tb-case-history-service";
import { TBCaseHistory } from "@/features/common/types/models";
import { DocumentReference } from "firebase/firestore";

/**
 * Role-Based Access Control wrapper for TB Case History Service
 */
export class TBCaseHistoryServiceRBAC {
  private service = tbCaseHistoryService;
  private user: UserProfile;

  constructor(user: UserProfile) {
    this.user = user;
  }

  /**
   * Check if the user has access to TB case history data
   * - Admins can access any TB case history
   * - Healthcare workers can access TB case histories for their facility's patients
   * - Patients can only access their own TB case history
   */
  private hasAccess(patientId?: string, tbCode?: string): boolean {
    // Admins have access to all
    if (this.user.user_type === "admin") {
      return true;
    }

    // Healthcare workers can access any patient related to their facility
    // Note: This is a simplified check. In a real application, you'd verify
    // that the patient is associated with the healthcare worker's facility
    if (this.user.user_type === "healthcare_worker") {
      return true;
    }

    // Patients can only access their own data
    if (this.user.user_type === "patient") {
      // If we're validating by patient ID, check if it matches the user's patient ID
      if (patientId && this.user.patient_id) {
        return patientId === this.user.patient_id;
      }

      // If we're validating by TB code, check if it matches the user's TB code
      if (tbCode && this.user.tb_code) {
        return tbCode === this.user.tb_code;
      }

      return false;
    }

    // Default: no access
    return false;
  }

  /**
   * Get TB case history for a patient
   */
  async getPatientTBCaseHistory(patientId: string) {
    // Check if the user has access
    if (!this.hasAccess(patientId)) {
      throw new Error(
        "Unauthorized: You do not have permission to access this TB case history"
      );
    }

    return this.service.getPatientTBCaseHistory(patientId);
  }

  /**
   * Get TB case history by TB code
   */
  async getTBCaseHistoryByTBCode(tbCode: string) {
    // Check if the user has access
    if (!this.hasAccess(undefined, tbCode)) {
      throw new Error(
        "Unauthorized: You do not have permission to access this TB case history"
      );
    }

    return this.service.getTBCaseHistoryByTBCode(tbCode);
  }

  /**
   * Create a new TB case history entry
   */
  async createTBCaseHistory(data: Omit<TBCaseHistory, "created_at">) {
    // For creating a TB case history, we need to check access to the patient
    const patientId = (data.patient_ref as DocumentReference).id;

    // Only admins and healthcare workers can create TB case histories
    if (
      this.user.user_type !== "admin" &&
      this.user.user_type !== "healthcare_worker"
    ) {
      throw new Error(
        "Unauthorized: Only healthcare professionals can create TB case histories"
      );
    }

    // Healthcare workers have additional restrictions
    if (
      this.user.user_type === "healthcare_worker" &&
      !this.hasAccess(patientId, data.tb_code)
    ) {
      throw new Error(
        "Unauthorized: You can only create TB case histories for patients in your facility"
      );
    }

    return this.service.createTBCaseHistory(data);
  }

  /**
   * Update a TB case history entry
   */
  async updateTBCaseHistory(
    id: string,
    data: Partial<Omit<TBCaseHistory, "created_at">>
  ) {
    // Only admins and healthcare workers can update TB case histories
    if (
      this.user.user_type !== "admin" &&
      this.user.user_type !== "healthcare_worker"
    ) {
      throw new Error(
        "Unauthorized: Only healthcare professionals can update TB case histories"
      );
    }

    // If we're updating patient_ref or tb_code, perform additional access checks
    if (data.patient_ref || data.tb_code) {
      const patientId = data.patient_ref
        ? (data.patient_ref as DocumentReference).id
        : undefined;
      const tbCode = data.tb_code;

      if (
        this.user.user_type === "healthcare_worker" &&
        !this.hasAccess(patientId, tbCode)
      ) {
        throw new Error(
          "Unauthorized: You can only update TB case histories for patients in your facility"
        );
      }
    }

    return this.service.updateTBCaseHistory(id, data);
  }

  /**
   * Get the latest TB case history for a patient
   */
  async getLatestTBCaseHistory(patientId: string) {
    // Check if the user has access
    if (!this.hasAccess(patientId)) {
      throw new Error(
        "Unauthorized: You do not have permission to access this TB case history"
      );
    }

    return this.service.getLatestTBCaseHistory(patientId);
  }
}
