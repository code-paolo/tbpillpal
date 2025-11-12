import {
  collection,
  query,
  where,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  Timestamp,
  DocumentReference,
  addDoc,
  serverTimestamp,
  orderBy,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Service for reminder operations with RBAC (Role-Based Access Control)
 */
export const reminderServiceRBAC = {
  /**
   * Get all pending reminders for a patient by TB code with role-based access control
   *
   * @param userId The current user ID
   * @param userType The current user type (admin, healthcare_worker, patient)
   * @param tbCode The TB code to filter reminders by
   * @returns Array of reminder objects
   */
  async getPendingRemindersByTbCode(
    userId: string,
    userType: string,
    tbCode: string
  ) {
    // Check authorization
    if (!this.canViewPatientReminders(userType)) {
      throw new Error(
        "Unauthorized: You don't have permission to view these reminders"
      );
    }

    try {
      const remindersRef = collection(db, "reminders");
      const q = query(
        remindersRef,
        where("tb_code", "==", tbCode),
        where("status", "==", "Pending")
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        due_date:
          doc.data().due_date instanceof Timestamp
            ? doc.data().due_date.toDate()
            : doc.data().due_date,
      }));
    } catch (error) {
      console.error("Error fetching reminders:", error);
      throw new Error("Failed to fetch reminders");
    }
  },

  /**
   * Get all reminders with role-based access control
   */
  async getAllReminders(userId: string, userType: string) {
    // First check if the user has permission to access all reminders
    if (!this.canViewAllReminders(userType)) {
      throw new Error(
        "Unauthorized: You don't have permission to view all reminders"
      );
    }

    try {
      // Correctly import the main COLLECTIONS object
      const { COLLECTIONS } = await import("@/lib/constants/collections");
      // Access the specific collection name as a property
      const remindersRef = collection(db, COLLECTIONS.REMINDERS);

      let remindersQuery;

      // If admin, get all reminders
      if (userType === "admin") {
        remindersQuery = query(remindersRef, orderBy("due_date", "desc"));
      }
      // If healthcare worker, get reminders for patients under their facility
      else if (userType === "healthcare_worker") {
        // First get the healthcare worker's facility
        // The COLLECTIONS object is already imported above, so we can use it directly here
        const healthcareWorkerQuery = query(
          collection(db, COLLECTIONS.HEALTHCARE_WORKER),
          where("user_ref", "==", doc(db, COLLECTIONS.USERS, userId)) // Assuming USERS is also in your COLLECTIONS object
        );

        const healthcareWorkerSnapshot = await getDocs(healthcareWorkerQuery);

        if (healthcareWorkerSnapshot.empty) {
          throw new Error("Healthcare worker not found");
        }

        const facilityRef =
          healthcareWorkerSnapshot.docs[0].data().facility_ref;

        if (!facilityRef) {
          throw new Error("Healthcare worker not assigned to a facility");
        }

        // Get patients under this facility
        const patientsQuery = query(
          collection(db, COLLECTIONS.PATIENTS),
          // Assuming the field is 'facility_ref' in your 'patients' collection based on previous context
          // If it's 'healthcare_facility_ref', please adjust.
          where("facility_ref", "==", facilityRef)
        );

        const patientsSnapshot = await getDocs(patientsQuery);

        // If no patients, return empty array
        if (patientsSnapshot.empty) {
          return [];
        }

        // Get patient references
        const patientRefs = patientsSnapshot.docs.map((doc) => doc.ref);

        // Get reminders for these patients
        remindersQuery = query(
          remindersRef,
          where("patient_ref", "in", patientRefs),
          orderBy("due_date", "desc")
        );
      } else {
        // For other user types
        throw new Error("Not implemented for this user type");
      }

      const snapshot = await getDocs(remindersQuery);

      return snapshot.docs.map((doc) => ({
        id: doc.id,
        ...(doc.data() as Record<string, any>),
      }));
    } catch (error) {
      console.error("Error getting all reminders:", error);

      // Rethrow if it's a permission error
      if (
        error instanceof Error &&
        (error.message.includes("Unauthorized") ||
          error.message.includes("Not implemented"))
      ) {
        throw error;
      }

      throw new Error("Failed to get reminders");
    }
  },

  /**
   * Check if user can view all reminders
   */
  canViewAllReminders(userType: string): boolean {
    return ["admin", "healthcare_worker"].includes(userType);
  },

  /**
   * Schedule medication reminders with role-based access control
   */
  async scheduleMedicationReminders(
    userId: string,
    userType: string,
    patientId: string,
    tbCode: string,
    startDate: Date,
    endDate: Date,
    medicationNames: string[]
  ) {
    if (!this.canCreateReminders(userType)) {
      throw new Error(
        "Unauthorized: You don't have permission to create reminders"
      );
    }

    try {
      // Create a proper DocumentReference for the patient
      const patientRef = doc(db, "patients", patientId);
      const remindersCollection = collection(db, "reminders");

      // Generate daily medication reminders
      const currentDate = new Date(startDate);
      const reminders = [];

      // Find active treatment phase for this patient
      let treatmentPhaseRef: DocumentReference | null = null;
      try {
        // First get the treatment plan
        const treatmentPlanQuery = query(
          collection(db, "treatment_plans"),
          where("patient_ref", "==", patientRef),
          where("tb_code", "==", tbCode),
          where("status", "==", "Ongoing")
        );
        const treatmentPlanSnapshot = await getDocs(treatmentPlanQuery);

        if (!treatmentPlanSnapshot.empty) {
          const treatmentPlanId = treatmentPlanSnapshot.docs[0].id;
          const treatmentPlanRef = doc(db, "treatment_plans", treatmentPlanId);

          // Now get the active phase
          const phaseQuery = query(
            collection(db, "treatment_phases"),
            where("treatment_plan_ref", "==", treatmentPlanRef),
            where("treatment_status", "==", "Ongoing")
          );
          const phaseSnapshot = await getDocs(phaseQuery);

          if (!phaseSnapshot.empty) {
            const phaseId = phaseSnapshot.docs[0].id;
            treatmentPhaseRef = doc(db, "treatment_phases", phaseId);
          }
        }
      } catch (error) {
        console.error("Error finding treatment phase:", error);
      }

      while (currentDate <= endDate) {
        for (const medication of medicationNames) {
          // Create reminder for this medication on this day
          await addDoc(remindersCollection, {
            patient_ref: patientRef,
            tb_code: tbCode,
            reminder_type: "MedicationIntake",
            linked_table: "medication_intakes",
            linked_id: "", // Will be filled when medication intake is recorded
            treatment_phase_ref: treatmentPhaseRef, // Link to current treatment phase
            due_date: new Date(currentDate),
            status: "Pending",
            notes: `Take ${medication} medication`,
            created_at: serverTimestamp(),
            sent_at: null,
            acknowledged_at: null,
            medication_name: medication,
          });
        }

        // Move to next day
        currentDate.setDate(currentDate.getDate() + 1);
      }

      return true;
    } catch (error) {
      console.error("Error scheduling medication reminders:", error);
      throw new Error("Failed to schedule medication reminders");
    }
  },

  /**
   * Schedule monthly checkup reminders with role-based access control
   */
  async scheduleMonthlyCheckups(
    userId: string,
    userType: string,
    patientId: string,
    tbCode: string,
    startDate: Date,
    months: number
  ) {
    if (!this.canCreateReminders(userType)) {
      throw new Error(
        "Unauthorized: You don't have permission to create reminders"
      );
    }

    try {
      // Create a proper DocumentReference for the patient
      const patientRef = doc(db, "patients", patientId);
      const remindersCollection = collection(db, "reminders");

      // Find the treatment plan for linking
      let treatmentPlanRef: DocumentReference | null = null;
      try {
        const treatmentPlanQuery = query(
          collection(db, "treatment_plans"),
          where("patient_ref", "==", patientRef),
          where("tb_code", "==", tbCode),
          where("status", "==", "Ongoing")
        );
        const treatmentPlanSnapshot = await getDocs(treatmentPlanQuery);

        if (!treatmentPlanSnapshot.empty) {
          const treatmentPlanId = treatmentPlanSnapshot.docs[0].id;
          treatmentPlanRef = doc(db, "treatment_plans", treatmentPlanId);
        }
      } catch (error) {
        console.error("Error finding treatment plan:", error);
      }

      // Generate monthly checkup reminders
      const currentDate = new Date(startDate);
      const reminders = [];

      for (let i = 0; i < months; i++) {
        // Add 1 month to the current date
        currentDate.setMonth(currentDate.getMonth() + 1);

        // Create reminder for monthly checkup
        const reminderDoc = await addDoc(remindersCollection, {
          patient_ref: patientRef,
          tb_code: tbCode,
          reminder_type: "MonthlyCheckup",
          linked_table: "monthly_checkups",
          linked_id: "", // Will be filled when checkup is recorded
          treatment_plan_ref: treatmentPlanRef, // Link to treatment plan
          due_date: new Date(currentDate),
          status: "Pending",
          notes: `Monthly checkup scheduled for ${currentDate.toLocaleDateString()}`,
          created_at: serverTimestamp(),
          sent_at: null,
          acknowledged_at: null,
        });

        reminders.push(reminderDoc);
      }

      return true;
    } catch (error) {
      console.error("Error scheduling monthly checkups:", error);
      throw new Error("Failed to schedule monthly checkups");
    }
  },

  /**
   * Mark a reminder as acknowledged with role-based access control
   */
  async markReminderAsAcknowledged(
    userId: string,
    userType: string,
    reminderId: string,
    tbCode: string
  ) {
    if (!this.canUpdateReminders(userType)) {
      throw new Error(
        "Unauthorized: You don't have permission to update reminders"
      );
    }

    try {
      const reminderRef = doc(db, "reminders", reminderId);
      await updateDoc(reminderRef, {
        status: "Acknowledged",
        acknowledged_at: serverTimestamp(),
      });

      return true;
    } catch (error) {
      console.error("Error acknowledging reminder:", error);
      throw new Error("Failed to acknowledge reminder");
    }
  },

  /**
   * Mark a reminder as completed with role-based access control
   */
  async markReminderAsCompleted(
    userId: string,
    userType: string,
    reminderId: string,
    tbCode: string
  ) {
    if (!this.canUpdateReminders(userType)) {
      throw new Error(
        "Unauthorized: You don't have permission to update reminders"
      );
    }

    try {
      const reminderRef = doc(db, "reminders", reminderId);
      await updateDoc(reminderRef, {
        status: "Completed",
        acknowledged_at: serverTimestamp(),
      });

      return true;
    } catch (error) {
      console.error("Error completing reminder:", error);
      throw new Error("Failed to complete reminder");
    }
  },

  /**
   * Cancel all pending reminders with role-based access control
   */
  async cancelAllPendingReminders(
    userId: string,
    userType: string,
    patientId: string,
    tbCode: string
  ) {
    if (!this.canUpdateReminders(userType)) {
      throw new Error(
        "Unauthorized: You don't have permission to cancel reminders"
      );
    }

    try {
      const remindersRef = collection(db, "reminders");
      const q = query(
        remindersRef,
        where("tb_code", "==", tbCode),
        where("status", "==", "Pending")
      );

      const querySnapshot = await getDocs(q);

      // Update each reminder to Cancelled status
      const updatePromises = querySnapshot.docs.map((reminderDoc) =>
        updateDoc(doc(db, "reminders", reminderDoc.id), {
          status: "Cancelled",
          updated_at: serverTimestamp(),
        })
      );

      await Promise.all(updatePromises);

      return true;
    } catch (error) {
      console.error("Error cancelling reminders:", error);
      throw new Error("Failed to cancel reminders");
    }
  },

  // Helper methods for authorization checks
  canViewPatientReminders(userType: string) {
    return ["admin", "healthcare_worker", "patient"].includes(userType);
  },

  canCreateReminders(userType: string) {
    return ["admin", "healthcare_worker"].includes(userType);
  },

  canUpdateReminders(userType: string) {
    return ["admin", "healthcare_worker", "patient"].includes(userType);
  },

  async canViewReminders(userId: string, patientId?: string): Promise<boolean> {
    // ... (logic for canViewReminders)
    return true; // Placeholder
  },

  async canManageReminder(
    userId: string,
    reminderId: string
  ): Promise<boolean> {
    // ... (logic for canManageReminder)
    return true; // Placeholder
  },

  // Example of how a function might use the COLLECTIONS constant correctly
  async getRemindersForPatient(patientId: string): Promise<any[]> {
    if (!patientId) {
      console.warn("getRemindersForPatient: patientId is required");
      return [];
    }
    try {
      const { COLLECTIONS } = await import("@/lib/constants/collections");
      const remindersRef = collection(db, COLLECTIONS.REMINDERS);

      let remindersQuery;
      const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      remindersQuery = query(
        remindersRef,
        where("patient_ref", "==", patientDocRef),
        orderBy("due_date", "asc")
      );

      const snapshot = await getDocs(remindersQuery);
      return snapshot.docs.map((doc) => ({
        id: doc.id,
        ...(doc.data() as Record<string, any>), // Explicit cast for spreading
      }));
    } catch (error) {
      console.error("Error fetching reminders for patient:", error);
      return [];
    }
  },
};
