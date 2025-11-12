import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  getDoc,
  getDocs,
  addDoc,
  serverTimestamp,
  Timestamp,
  DocumentData,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { NOTIFICATION_TYPES } from "@/features/notifications/notification-constants";
import { medicationService } from "../../features/medications/medication-service";
import { notificationService } from "../../features/notifications/notification-service";

/**
 * Class to handle medication intake triggers for notification generation
 * This is a client-side implementation of what would normally be a Cloud Function
 */
export class MedicationTriggerHandler {
  private unsubscribers: (() => void)[] = [];
  private initialized: boolean = false;

  /**
   * Initialize the trigger handler to listen for missed doses
   */
  public initialize(): void {
    if (this.initialized) return;

    console.log("[MedicationTrigger] Initializing missed dose trigger handler");

    // Query for medication intakes that are marked as Missed
    const missedDosesQuery = query(
      collection(db, "medication_intake"),
      where("adherence_status", "==", "Missed")
    );

    // Subscribe to changes - this acts as a server-side trigger but on the client
    const unsubscribe = onSnapshot(
      missedDosesQuery,
      async (snapshot) => {
        // Process only the newly added items with status "Missed"
        const newMissedDoses = snapshot
          .docChanges()
          .filter(
            (change) => change.type === "added" || change.type === "modified"
          )
          .map((change) => ({ id: change.doc.id, ...change.doc.data() }));

        if (newMissedDoses.length > 0) {
          console.log(
            `[MedicationTrigger] Detected ${newMissedDoses.length} new missed doses`
          );

          for (const missedDose of newMissedDoses) {
            await this.handleMissedDose(missedDose);
          }
        }
      },
      (error) => {
        console.error(
          "[MedicationTrigger] Error in missed dose trigger:",
          error
        );
      }
    );

    this.unsubscribers.push(unsubscribe);
    this.initialized = true;
    console.log("[MedicationTrigger] Missed dose trigger handler initialized");
  }

  /**
   * Clean up subscription when no longer needed
   */
  public cleanup(): void {
    console.log("Cleaning up medication trigger handler");
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
    this.unsubscribers = [];
    this.initialized = false;
    console.log("[MedicationTrigger] Trigger handler cleaned up");
  }

  /**
   * Handle a missed dose by creating notifications
   */
  private async handleMissedDose(missedDose: any): Promise<void> {
    try {
      // Extract necessary data
      const patientRef = missedDose.patient_ref;
      const tbCode = missedDose.tb_code;

      if (!patientRef || !tbCode) {
        console.error(
          "[MedicationTrigger] Missing patient reference or TB code in missed dose"
        );
        return;
      }

      // Create a medication intake reference
      const medicationIntakeRef = doc(db, "medication_intake", missedDose.id);

      // Get patient details
      let patientName = "Patient";
      try {
        const patientDoc = await getDoc(patientRef);

        if (patientDoc.exists()) {
          const patientData = patientDoc.data() as DocumentData;

          // If patient has a user reference, get the user's name
          if (patientData.user_ref) {
            const userDoc = await getDoc(patientData.user_ref);
            if (userDoc.exists()) {
              const userData = userDoc.data() as DocumentData;
              patientName = `${userData.first_name || ""} ${
                userData.last_name || ""
              }`.trim();
            }
          }
        }
      } catch (error) {
        console.error(
          "[MedicationTrigger] Error fetching patient details:",
          error
        );
      }

      // Construct notification message
      const message = `${patientName} (${tbCode}) missed a ${
        missedDose.medication_name
      } dose on ${
        missedDose.intake_time instanceof Date
          ? missedDose.intake_time.toLocaleString()
          : (missedDose.intake_time?.toDate?.() || new Date()).toLocaleString()
      }`;

      // Find healthcare workers to notify
      const notifyHealthcareWorkers = async () => {
        try {
          // Query for healthcare workers assigned to this patient's facility
          let facilityRef;
          try {
            // Try to get facility reference from patient
            const patientDoc = await getDoc(patientRef);
            if (patientDoc.exists()) {
              const patientData = patientDoc.data() as DocumentData;
              if (patientData.facility_ref) {
                facilityRef = patientData.facility_ref;
              }
            }
          } catch (error) {
            console.error(
              "[MedicationTrigger] Error getting facility reference:",
              error
            );
          }

          // Query for healthcare workers
          let healthcareWorkersQuery;
          if (facilityRef) {
            // If we have a facility reference, find healthcare workers for that facility
            healthcareWorkersQuery = query(
              collection(db, "healthcare_workers"),
              where("facility_ref", "==", facilityRef)
            );
          } else {
            // Otherwise, get all healthcare workers
            healthcareWorkersQuery = collection(db, "healthcare_workers");
          }

          const healthcareWorkersSnapshot = await getDocs(
            healthcareWorkersQuery
          );

          if (healthcareWorkersSnapshot.empty) {
            console.log(
              "[MedicationTrigger] No healthcare workers found to notify"
            );
            return;
          }

          // Create a notification for each healthcare worker
          for (const healthcareWorkerDoc of healthcareWorkersSnapshot.docs) {
            const healthcareWorkerRef = doc(
              db,
              "healthcare_workers",
              healthcareWorkerDoc.id
            );

            await addDoc(collection(db, "notifications"), {
              patient_ref: patientRef,
              tb_code: tbCode,
              triggered_by: "system",
              notification_type: NOTIFICATION_TYPES.MISSED_DOSE,
              related_intake_ref: medicationIntakeRef,
              notified_user_ref: healthcareWorkerRef,
              message,
              status: "Unread",
              created_at: serverTimestamp(),
            });

            console.log(
              `[MedicationTrigger] Created notification for healthcare worker: ${healthcareWorkerDoc.id}`
            );
          }
        } catch (error) {
          console.error(
            "[MedicationTrigger] Error creating healthcare worker notifications:",
            error
          );
        }
      };

      // Find admins to notify
      const notifyAdmins = async () => {
        try {
          const adminsQuery = collection(db, "admin");
          const adminsSnapshot = await getDocs(adminsQuery);

          if (adminsSnapshot.empty) {
            console.log("[MedicationTrigger] No admins found to notify");
            return;
          }

          // Create a notification for each admin
          for (const adminDoc of adminsSnapshot.docs) {
            const adminRef = doc(db, "admin", adminDoc.id);

            await addDoc(collection(db, "notifications"), {
              patient_ref: patientRef,
              tb_code: tbCode,
              triggered_by: "system",
              notification_type: NOTIFICATION_TYPES.MISSED_DOSE,
              related_intake_ref: medicationIntakeRef,
              notified_user_ref: adminRef,
              message,
              status: "Unread",
              created_at: serverTimestamp(),
            });

            console.log(
              `[MedicationTrigger] Created notification for admin: ${adminDoc.id}`
            );
          }
        } catch (error) {
          console.error(
            "[MedicationTrigger] Error creating admin notifications:",
            error
          );
        }
      };

      // Notify both healthcare workers and admins
      await Promise.all([notifyHealthcareWorkers(), notifyAdmins()]);

      console.log(
        "[MedicationTrigger] Successfully created notifications for missed dose"
      );
    } catch (error) {
      console.error("[MedicationTrigger] Error handling missed dose:", error);
    }
  }
}

// Create a singleton instance to use across the application
export const medicationTriggerHandler = new MedicationTriggerHandler();
