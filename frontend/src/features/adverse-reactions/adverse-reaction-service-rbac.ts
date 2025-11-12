import { DocumentReference } from "firebase/firestore";
import {
  adverseReactionService,
  AdverseReaction,
  ReactionSeverity,
} from "./adverse-reaction-service";
import { User } from "../auth/auth-types";

/**
 * Role-based access control wrapper for the adverse reaction service
 */
export class AdverseReactionServiceRBAC {
  private user: User | null;

  constructor(currentUser: User | null) {
    this.user = currentUser;
  }

  /**
   * Check if the current user has access to operate on this data
   * @param patientRef Optional patient reference to check against
   * @returns boolean indicating if the user has access
   */
  private hasAccess(patientRef?: DocumentReference): boolean {
    if (!this.user) {
      return false;
    }

    // Admins have access to everything
    if (this.user.user_type === "admin") {
      return true;
    }

    // Healthcare workers have access to their patients or all patients if patientRef is not provided
    if (this.user.user_type === "healthcare_worker") {
      return true;
    }

    // Patients only have access to their own data
    if (this.user.user_type === "patient" && patientRef) {
      // For patient users, we'd need to fetch the patient document
      // This is a simplified version - in a real implementation, we'd check
      // if the patient reference matches the current user's patient record

      // Since we don't have direct access to patient_ref in User interface,
      // this would require an additional query to patient collection
      // For now, returning false to be safe
      return false;
    }

    return false;
  }

  /**
   * Get an adverse reaction by ID with RBAC
   */
  async getById(id: string): Promise<AdverseReaction | null> {
    // First, get the reaction to check access
    const reaction = await adverseReactionService.getAdverseReactionById(id);

    if (!reaction) {
      return null;
    }

    // Check access based on the patient reference
    if (!this.hasAccess(reaction.patient_ref)) {
      throw new Error(
        "Access denied: You don't have permission to view this adverse reaction"
      );
    }

    return reaction;
  }

  /**
   * Get adverse reactions by patient with RBAC
   */
  async getByPatient(
    patientRef: DocumentReference
  ): Promise<AdverseReaction[]> {
    if (!this.hasAccess(patientRef)) {
      throw new Error(
        "Access denied: You don't have permission to view adverse reactions for this patient"
      );
    }

    return adverseReactionService.getAdverseReactionsByPatient(patientRef);
  }

  /**
   * Get adverse reactions by TB code with RBAC
   */
  async getByTbCode(tbCode: string): Promise<AdverseReaction[]> {
    // For TB code, we need to verify the first result to check access
    const reactions = await adverseReactionService.getAdverseReactionsByTbCode(
      tbCode
    );

    if (reactions.length > 0) {
      const firstReaction = reactions[0];
      if (!this.hasAccess(firstReaction.patient_ref)) {
        throw new Error(
          "Access denied: You don't have permission to view adverse reactions for this patient"
        );
      }
    }

    return reactions;
  }

  /**
   * Create an adverse reaction with RBAC
   */
  async createAdverseReaction(
    data: Omit<AdverseReaction, "id" | "created_at" | "updated_at">
  ): Promise<string> {
    if (!this.hasAccess(data.patient_ref)) {
      throw new Error(
        "Access denied: You don't have permission to create adverse reactions for this patient"
      );
    }

    // Only healthcare workers and admins can create adverse reactions
    if (
      this.user?.user_type !== "healthcare_worker" &&
      this.user?.user_type !== "admin"
    ) {
      throw new Error(
        "Access denied: Only healthcare workers and admins can create adverse reactions"
      );
    }

    return adverseReactionService.createAdverseReaction(data);
  }

  /**
   * Update an adverse reaction with RBAC
   */
  async updateAdverseReaction(
    id: string,
    data: Partial<AdverseReaction>
  ): Promise<void> {
    // First, get the reaction to check access
    const reaction = await adverseReactionService.getAdverseReactionById(id);

    if (!reaction) {
      throw new Error("Adverse reaction not found");
    }

    if (!this.hasAccess(reaction.patient_ref)) {
      throw new Error(
        "Access denied: You don't have permission to update this adverse reaction"
      );
    }

    // Only healthcare workers and admins can update adverse reactions
    if (
      this.user?.user_type !== "healthcare_worker" &&
      this.user?.user_type !== "admin"
    ) {
      throw new Error(
        "Access denied: Only healthcare workers and admins can update adverse reactions"
      );
    }

    await adverseReactionService.updateAdverseReaction(id, data);
  }

  /**
   * Resolve an adverse reaction with RBAC
   */
  async resolveAdverseReaction(
    id: string,
    resolutionNotes: string
  ): Promise<void> {
    // First, get the reaction to check access
    const reaction = await adverseReactionService.getAdverseReactionById(id);

    if (!reaction) {
      throw new Error("Adverse reaction not found");
    }

    if (!this.hasAccess(reaction.patient_ref)) {
      throw new Error(
        "Access denied: You don't have permission to resolve this adverse reaction"
      );
    }

    // Only healthcare workers and admins can resolve adverse reactions
    if (
      this.user?.user_type !== "healthcare_worker" &&
      this.user?.user_type !== "admin"
    ) {
      throw new Error(
        "Access denied: Only healthcare workers and admins can resolve adverse reactions"
      );
    }

    await adverseReactionService.resolveAdverseReaction(id, resolutionNotes);
  }

  /**
   * Delete an adverse reaction with RBAC
   */
  async deleteAdverseReaction(id: string): Promise<void> {
    // First, get the reaction to check access
    const reaction = await adverseReactionService.getAdverseReactionById(id);

    if (!reaction) {
      throw new Error("Adverse reaction not found");
    }

    if (!this.hasAccess(reaction.patient_ref)) {
      throw new Error(
        "Access denied: You don't have permission to delete this adverse reaction"
      );
    }

    // Only admins can delete adverse reactions
    if (this.user?.user_type !== "admin") {
      throw new Error(
        "Access denied: Only admins can delete adverse reactions"
      );
    }

    await adverseReactionService.deleteAdverseReaction(id);
  }

  /**
   * Get unresolved adverse reactions for a patient with RBAC
   */
  async getUnresolvedReactions(
    patientRef: DocumentReference
  ): Promise<AdverseReaction[]> {
    if (!this.hasAccess(patientRef)) {
      throw new Error(
        "Access denied: You don't have permission to view adverse reactions for this patient"
      );
    }

    return adverseReactionService.getUnresolvedReactionsByPatient(patientRef);
  }

  /**
   * Check if a patient has any severe unresolved adverse reactions with RBAC
   */
  async hasSevereUnresolvedReactions(
    patientRef: DocumentReference
  ): Promise<boolean> {
    if (!this.hasAccess(patientRef)) {
      throw new Error(
        "Access denied: You don't have permission to view adverse reactions for this patient"
      );
    }

    return adverseReactionService.hasSevereUnresolvedReactions(patientRef);
  }
}
