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
  DocumentReference,
  orderBy,
  limitToLast,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { NOTIFICATION_TYPES } from "./notification-constants";
import { notificationService } from "./notification-service";
import { COLLECTIONS } from "@/lib/constants/collections";

/**
 * Class to handle real-time monitoring of medication intake, weight changes, and treatment phases
 * Listens for missed doses and creates notifications in Firestore
 */
export class MedicationNotificationHandler {
  private unsubscribers: (() => void)[] = [];
  private initialized: boolean = false;

  /**
   * Initialize the medication notification handler
   */
  public initialize(): void {
    if (this.initialized) return;

    console.log("[MedicationNotificationHandler] Initializing...");

    this.monitorMissedDoses();
    this.monitorWeightChanges();
    this.monitorPhaseTransitions();

    this.initialized = true;
  }

  /**
   * Monitor for missed medication doses and generate notifications
   */
  private monitorMissedDoses(): void {
    const missedDosesQuery = query(
      collection(db, COLLECTIONS.MEDICATION_INTAKES),
      where("adherence_status", "==", "Missed")
    );

    // Set up real-time listener
    const unsubscribe = onSnapshot(
      missedDosesQuery,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          // Only process newly added missed dose records
          if (change.type === "added") {
            const missedDose = {
              id: change.doc.id,
              ...change.doc.data(),
            };

            // Handle the missed dose by creating notifications
            this.handleMissedDose(missedDose);
          }
        });
      },
      (error) => {
        console.error(
          "[MedicationNotificationHandler] Error monitoring missed doses:",
          error
        );
      }
    );

    this.unsubscribers.push(unsubscribe);
  }

  /**
   * Monitor for weight changes that cross weight bands
   */
  private monitorWeightChanges(): void {
    const weightQuery = query(
      collection(db, COLLECTIONS.PATIENT_WEIGHTS),
      orderBy("created_at", "desc")
    );

    // Set up real-time listener
    const unsubscribe = onSnapshot(
      weightQuery,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          // Only process newly added weight records
          if (change.type === "added") {
            const weightRecord = {
              id: change.doc.id,
              ...change.doc.data(),
            };

            // Check if weight crosses a weight band
            this.handleWeightChange(weightRecord);
          }
        });
      },
      (error) => {
        console.error(
          "[MedicationNotificationHandler] Error monitoring weight changes:",
          error
        );
      }
    );

    this.unsubscribers.push(unsubscribe);
  }

  /**
   * Monitor for treatment phase transitions
   */
  private monitorPhaseTransitions(): void {
    const phaseQuery = query(
      collection(db, "treatment_phase"),
      where("phase_name", "==", "Intensive")
    );

    // Set up real-time listener
    const unsubscribe = onSnapshot(
      phaseQuery,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          // Check for updated phase status
          if (change.type === "modified") {
            const phase = {
              id: change.doc.id,
              ...change.doc.data(),
            } as {
              id: string;
              phase_name: string;
              treatment_status: string;
              treatment_plan_ref: DocumentReference;
              tb_code: string;
              patient_ref: DocumentReference;
            };

            // Check if phase has completed
            if (phase.treatment_status === "Completed") {
              this.handlePhaseCompletion(phase);
            }
          }
        });
      },
      (error) => {
        console.error(
          "[MedicationNotificationHandler] Error monitoring phase transitions:",
          error
        );
      }
    );

    this.unsubscribers.push(unsubscribe);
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
          "[MedicationNotificationHandler] Missing patient reference or TB code in missed dose"
        );
        return;
      }

      // Get the active treatment plan for the patient
      const treatmentPlansQuery = query(
        collection(db, COLLECTIONS.HEALTHCARE_WORKER),
        where("patient_ref", "==", patientRef),
        where("status", "==", "Ongoing")
      );
      const treatmentPlansSnapshot = await getDocs(treatmentPlansQuery);

      if (treatmentPlansSnapshot.empty) {
        console.log(
          "[MedicationNotificationHandler] No active treatment plan for patient"
        );
        return; // No active treatment plan, so don't process
      }

      const treatmentPlan =
        treatmentPlansSnapshot.docs[0].data() as DocumentData;
      const startDate = treatmentPlan.start_date; // Assuming 'start_date' is a Timestamp or Date

      // Check if the intake_time is after the treatment start date
      const intakeTime =
        missedDose.intake_time instanceof Timestamp
          ? missedDose.intake_time.toDate()
          : new Date(missedDose.intake_time);
      const startTime =
        startDate instanceof Timestamp
          ? startDate.toDate()
          : new Date(startDate);

      if (intakeTime < startTime) {
        console.log(
          "[MedicationNotificationHandler] Intake time is before treatment start date, ignoring"
        );
        return; // Don't process if intake_time is before start_date
      }

      // Create a medication intake reference
      const medicationIntakeRef = doc(
        db,
        COLLECTIONS.MEDICATION_INTAKES,
        missedDose.id
      );

      // Get patient details
      let patientName = "Patient";
      try {
        // Ensure we're using a proper Firestore document reference
        let patientDocRef;

        // Check if patientRef is already a DocumentReference
        if (patientRef.path && typeof patientRef.path === "string") {
          patientDocRef = patientRef;
        }
        // Check if it's a string ID
        else if (typeof patientRef === "string") {
          patientDocRef = doc(db, "patients", patientRef);
        }
        // Check if it has an ID property (serialized reference)
        else if (patientRef.id) {
          patientDocRef = doc(db, "patients", patientRef.id);
        }
        // Check if it has a document path stored as string
        else if (typeof patientRef === "object" && patientRef.path) {
          const pathParts = patientRef.path.split("/");
          if (pathParts.length >= 2) {
            const collectionName = pathParts[pathParts.length - 2];
            const docId = pathParts[pathParts.length - 1];
            patientDocRef = doc(db, collectionName, docId);
          }
        }

        if (!patientDocRef) {
          console.error(
            "[MedicationNotificationHandler] Invalid patient reference format:",
            patientRef
          );
          return;
        }

        const patientDoc = await getDoc(patientDocRef);

        if (patientDoc.exists()) {
          const patientData = patientDoc.data() as DocumentData;

          // If patient has a user reference, get the user's name
          if (patientData.user_ref) {
            // Ensure user reference is proper as well
            let userDocRef;
            const userRef = patientData.user_ref;

            if (userRef.path && typeof userRef.path === "string") {
              userDocRef = userRef;
            } else if (typeof userRef === "string") {
              userDocRef = doc(db, "users", userRef);
            } else if (userRef.id) {
              userDocRef = doc(db, "users", userRef.id);
            } else if (typeof userRef === "object" && userRef.path) {
              const pathParts = userRef.path.split("/");
              if (pathParts.length >= 2) {
                const collectionName = pathParts[pathParts.length - 2];
                const docId = pathParts[pathParts.length - 1];
                userDocRef = doc(db, collectionName, docId);
              }
            }

            if (userDocRef) {
              const userDoc = await getDoc(userDocRef);
              if (userDoc.exists()) {
                const userData = userDoc.data() as DocumentData;
                patientName = `${userData.first_name || ""} ${
                  userData.last_name || ""
                }`.trim();
              }
            }
          }
        }
      } catch (error) {
        console.error(
          "[MedicationNotificationHandler] Error fetching patient details:",
          error
        );
      }

      // Construct notification message
      const message = `${patientName} (${tbCode}) missed a ${
        missedDose.medication_name
      } dose on ${intakeTime.toLocaleString()}`;

      // Get healthcare workers to notify
      const notifyHealthcareWorkers = async () => {
        try {
          // Query for users who are healthcare workers
          const healthcareWorkersQuery = query(
            collection(db, COLLECTIONS.HEALTHCARE_WORKER),
            where("user_type", "==", "healthcare_worker")
          );
          const healthcareWorkersSnapshot = await getDocs(
            healthcareWorkersQuery
          );

          if (healthcareWorkersSnapshot.empty) {
            console.log(
              "[MedicationNotificationHandler] No healthcare workers found to notify"
            );
            return;
          }

          // Create notifications sequentially to avoid race conditions
          for (const healthcareWorkerDoc of healthcareWorkersSnapshot.docs) {
            // Reference to user document directly
            const userRef = doc(db, "users", healthcareWorkerDoc.id);

            try {
              await notificationService.createNotification({
                patient_ref: patientRef,
                tb_code: tbCode,
                triggered_by: "system",
                notification_type: NOTIFICATION_TYPES.MISSED_DOSE as any,
                related_intake_ref: medicationIntakeRef,
                notified_user_ref: userRef,
                message,
                status: "Unread",
              });

              console.log(
                `[MedicationNotificationHandler] Created notification for healthcare worker: ${healthcareWorkerDoc.id}`
              );
            } catch (notificationError) {
              console.error(
                `[MedicationNotificationHandler] Failed to create notification for healthcare worker ${healthcareWorkerDoc.id}:`,
                notificationError
              );
              // Continue with the next healthcare worker despite the error
            }
          }
        } catch (error) {
          console.error(
            "[MedicationNotificationHandler] Error creating healthcare worker notifications:",
            error
          );
        }
      };

      // Find admins to notify
      const notifyAdmins = async () => {
        try {
          // Query for users who are admins
          const adminsQuery = query(
            collection(db, COLLECTIONS.USERS),
            where("user_type", "==", "admin")
          );
          const adminsSnapshot = await getDocs(adminsQuery);

          if (adminsSnapshot.empty) {
            console.log(
              "[MedicationNotificationHandler] No admins found to notify"
            );
            return;
          }

          // Create a notification for each admin sequentially
          for (const adminDoc of adminsSnapshot.docs) {
            // Reference to user document directly
            const userRef = doc(db, COLLECTIONS.USERS, adminDoc.id);

            try {
              await notificationService.createNotification({
                patient_ref: patientRef,
                tb_code: tbCode,
                triggered_by: "system",
                notification_type: NOTIFICATION_TYPES.MISSED_DOSE as any,
                related_intake_ref: medicationIntakeRef,
                notified_user_ref: userRef,
                message,
                status: "Unread",
              });

              console.log(
                `[MedicationNotificationHandler] Created notification for admin: ${adminDoc.id}`
              );
            } catch (notificationError) {
              console.error(
                `[MedicationNotificationHandler] Failed to create notification for admin ${adminDoc.id}:`,
                notificationError
              );
              // Continue with the next admin despite the error
            }
          }
        } catch (error) {
          console.error(
            "[MedicationNotificationHandler] Error creating admin notifications:",
            error
          );
        }
      };

      // Create a reminder for follow-up
      const createReminder = async () => {
        try {
          // First, check if a reminder for this missed dose already exists
          const existingRemindersQuery = query(
            collection(db, COLLECTIONS.REMINDERS),
            where("linked_table", "==", "medication_intakes"),
            where("linked_id", "==", missedDose.id),
            where("reminder_type", "==", "MissedDoseFollowup")
          );

          const existingReminders = await getDocs(existingRemindersQuery);

          // If a reminder already exists, don't create another one
          if (!existingReminders.empty) {
            console.log(
              `[MedicationNotificationHandler] Reminder for this missed dose already exists, skipping creation`
            );
            return;
          }

          // Create a follow-up reminder for 24 hours later
          const followupDate = new Date();
          followupDate.setHours(followupDate.getHours() + 24);

          await addDoc(collection(db, COLLECTIONS.REMINDERS), {
            patient_ref: patientRef,
            tb_code: tbCode,
            reminder_type: "MissedDoseFollowup",
            linked_table: "medication_intakes",
            linked_id: missedDose.id,
            due_date: followupDate,
            status: "Pending",
            notes: `Follow up with patient regarding missed dose of ${missedDose.medication_name}`,
            created_at: serverTimestamp(),
            sent_at: null,
            acknowledged_at: null,
          });

          console.log(
            `[MedicationNotificationHandler] Created follow-up reminder for missed dose`
          );
        } catch (error) {
          // Check if this is a "document already exists" error
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          if (errorMessage.includes("already exists")) {
            console.log(
              `[MedicationNotificationHandler] Reminder already exists, ignoring duplicate`
            );
          } else {
            console.error(
              "[MedicationNotificationHandler] Error creating reminder:",
              error
            );
          }
        }
      };

      // Notify both healthcare workers and admins, and create a reminder
      await Promise.all([
        notifyHealthcareWorkers(),
        notifyAdmins(),
        createReminder(),
      ]);

      console.log(
        "[MedicationNotificationHandler] Successfully created notifications for missed dose"
      );
    } catch (error) {
      console.error(
        "[MedicationNotificationHandler] Error handling missed dose:",
        error
      );
    }
  }

  /**
   * Handle weight change that crosses weight bands
   */
  private async handleWeightChange(weightRecord: any): Promise<void> {
    try {
      const patientRef = weightRecord.patient_ref;
      const tbCode = weightRecord.tb_code;
      const newWeight = weightRecord.weight;

      if (!patientRef || !tbCode || !newWeight) {
        console.log(
          "[MedicationNotificationHandler] Missing data in weight record"
        );
        return;
      }

      // Ensure we're using a proper Firestore document reference
      let patientDocRef;

      // Check if patientRef is already a DocumentReference
      if (patientRef.path && typeof patientRef.path === "string") {
        patientDocRef = patientRef;
      }
      // Check if it's a string ID
      else if (typeof patientRef === "string") {
        patientDocRef = doc(db, "patients", patientRef);
      }
      // Check if it has an ID property (serialized reference)
      else if (patientRef.id) {
        patientDocRef = doc(db, "patients", patientRef.id);
      }
      // Check if it has a document path stored as string
      else if (typeof patientRef === "object" && patientRef.path) {
        const pathParts = patientRef.path.split("/");
        if (pathParts.length >= 2) {
          const collectionName = pathParts[pathParts.length - 2];
          const docId = pathParts[pathParts.length - 1];
          patientDocRef = doc(db, collectionName, docId);
        }
      }

      if (!patientDocRef) {
        console.error(
          "[MedicationNotificationHandler] Invalid patient reference format in weight record:",
          patientRef
        );
        return;
      }

      // Get patient info to determine if adult or pediatric
      const patientDoc = await getDoc(patientDocRef);
      if (!patientDoc.exists()) {
        console.log("[MedicationNotificationHandler] Patient does not exist");
        return;
      }

      const patientData = patientDoc.data() as DocumentData;

      // Get user data to determine age (adult vs pediatric)
      let isAdult = true; // Default to adult
      if (patientData.user_ref) {
        const userDoc = await getDoc(patientData.user_ref);
        if (userDoc.exists()) {
          const userData = userDoc.data() as DocumentData;
          if (userData.birth_date) {
            const birthDate =
              userData.birth_date instanceof Timestamp
                ? userData.birth_date.toDate()
                : new Date(userData.birth_date);

            const ageInYears =
              (new Date().getTime() - birthDate.getTime()) /
              (1000 * 60 * 60 * 24 * 365.25);
            isAdult = ageInYears >= 18;
          }
        }
      }

      // Get previous weight to check if weight band has changed
      const previousWeightsQuery = query(
        collection(db, COLLECTIONS.PATIENT_WEIGHTS),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "desc"),
        limitToLast(2)
      );

      const previousWeightsSnapshot = await getDocs(previousWeightsQuery);

      // If this is the first weight record, no comparison needed
      if (previousWeightsSnapshot.size <= 1) {
        console.log(
          "[MedicationNotificationHandler] No previous weight to compare"
        );
        return;
      }

      // Get previous weight
      let previousWeight = 0;
      previousWeightsSnapshot.forEach((doc) => {
        const data = doc.data();
        if (doc.id !== weightRecord.id) {
          previousWeight = data.weight;
        }
      });

      // Calculate weight band for current and previous weight
      const currentWeightBand = this.getWeightBand(newWeight, isAdult);
      const previousWeightBand = this.getWeightBand(previousWeight, isAdult);

      // If weight band has changed, update dosage and notify
      if (currentWeightBand !== previousWeightBand) {
        // Update active treatment plans
        const treatmentPlansQuery = query(
          collection(db, "treatment_plans"),
          where("patient_ref", "==", patientRef),
          where("tb_code", "==", tbCode),
          where("status", "==", "Ongoing")
        );

        const treatmentPlansSnapshot = await getDocs(treatmentPlansQuery);

        if (!treatmentPlansSnapshot.empty) {
          const treatmentPlanDoc = treatmentPlansSnapshot.docs[0];
          const treatmentPlanId = treatmentPlanDoc.id;

          // Update treatment plan with new dosage information
          await updateDoc(doc(db, "treatment_plans", treatmentPlanId), {
            weight_band: currentWeightBand,
            updated_at: serverTimestamp(),
          });

          // Create notification about dosage change
          const message = `Patient ${tbCode} weight has changed from ${previousWeight}kg to ${newWeight}kg, crossing into a new weight band (${previousWeightBand} to ${currentWeightBand}). Medication dosage should be adjusted.`;

          // Notify healthcare workers
          const healthcareWorkersQuery = query(
            collection(db, COLLECTIONS.USERS),
            where("user_type", "==", "healthcare_worker")
          );
          const healthcareWorkersSnapshot = await getDocs(
            healthcareWorkersQuery
          );

          for (const healthcareWorkerDoc of healthcareWorkersSnapshot.docs) {
            const userRef = doc(db, "users", healthcareWorkerDoc.id);

            await notificationService.createNotification({
              patient_ref: patientRef,
              tb_code: tbCode,
              triggered_by: "system",
              notification_type: NOTIFICATION_TYPES.WEIGHT_BAND_CHANGE as any,
              notified_user_ref: userRef,
              message,
              status: "Unread",
            });
          }

          console.log(
            `[MedicationNotificationHandler] Weight band changed from ${previousWeightBand} to ${currentWeightBand}`
          );
        }
      }
    } catch (error) {
      console.error(
        "[MedicationNotificationHandler] Error handling weight change:",
        error
      );
    }
  }

  /**
   * Determine weight band based on weight and age
   */
  private getWeightBand(weight: number, isAdult: boolean): string {
    if (isAdult || weight >= 25) {
      // Adult weight bands
      if (weight >= 25 && weight <= 37) return "25-37kg";
      if (weight >= 38 && weight <= 54) return "38-54kg";
      if (weight >= 55 && weight <= 70) return "55-70kg";
      if (weight > 70) return "70+kg";
    } else {
      // Pediatric weight bands
      if (weight >= 4 && weight <= 7) return "4-7kg";
      if (weight >= 8 && weight <= 11) return "8-11kg";
      if (weight >= 12 && weight <= 15) return "12-15kg";
      if (weight >= 16 && weight <= 24) return "16-24kg";
    }
    return "unknown";
  }

  /**
   * Handle completion of a treatment phase
   */
  private async handlePhaseCompletion(phase: any): Promise<void> {
    try {
      const treatmentPlanRef = phase.treatment_plan_ref;
      const tbCode = phase.tb_code;

      if (!treatmentPlanRef || !tbCode) {
        console.error(
          "[MedicationNotificationHandler] Missing data in phase record"
        );
        return;
      }

      // Ensure treatment plan reference is valid
      let treatmentPlanDocRef;

      if (treatmentPlanRef.path && typeof treatmentPlanRef.path === "string") {
        treatmentPlanDocRef = treatmentPlanRef;
      } else if (typeof treatmentPlanRef === "string") {
        treatmentPlanDocRef = doc(db, "treatment_plans", treatmentPlanRef);
      } else if (treatmentPlanRef.id) {
        treatmentPlanDocRef = doc(db, "treatment_plans", treatmentPlanRef.id);
      } else if (
        typeof treatmentPlanRef === "object" &&
        treatmentPlanRef.path
      ) {
        const pathParts = treatmentPlanRef.path.split("/");
        if (pathParts.length >= 2) {
          const collectionName = pathParts[pathParts.length - 2];
          const docId = pathParts[pathParts.length - 1];
          treatmentPlanDocRef = doc(db, collectionName, docId);
        }
      }

      if (!treatmentPlanDocRef) {
        console.error(
          "[MedicationNotificationHandler] Invalid treatment plan reference format:",
          treatmentPlanRef
        );
        return;
      }

      // Determine if this is the intensive phase
      if (phase.phase_name === "Intensive") {
        // Schedule sputum test for the end of intensive phase
        const patientRef = phase.patient_ref;

        // Ensure patient reference is valid
        let patientDocRef;

        if (patientRef.path && typeof patientRef.path === "string") {
          patientDocRef = patientRef;
        } else if (typeof patientRef === "string") {
          patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientRef);
        } else if (patientRef.id) {
          patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientRef.id);
        } else if (typeof patientRef === "object" && patientRef.path) {
          const pathParts = patientRef.path.split("/");
          if (pathParts.length >= 2) {
            const collectionName = pathParts[pathParts.length - 2];
            const docId = pathParts[pathParts.length - 1];
            patientDocRef = doc(db, collectionName, docId);
          }
        }

        if (!patientDocRef) {
          console.error(
            "[MedicationNotificationHandler] Invalid patient reference format in phase record:",
            patientRef
          );
          return;
        }

        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + 7); // Schedule 1 week from now

        // Create a reminder for sputum re-evaluation
        await addDoc(collection(db, COLLECTIONS.REMINDERS), {
          patient_ref: patientDocRef,
          tb_code: tbCode,
          reminder_type: "SputumReEvaluation",
          linked_table: "treatment_phase",
          linked_id: phase.id,
          due_date: dueDate,
          status: "Pending",
          notes: "Sputum re-evaluation required at the end of intensive phase",
          created_at: serverTimestamp(),
          sent_at: null,
          acknowledged_at: null,
        });

        // Notify healthcare workers
        const healthcareWorkersQuery = query(
          collection(db, COLLECTIONS.USERS),
          where("user_type", "==", "healthcare_worker")
        );
        const healthcareWorkersSnapshot = await getDocs(healthcareWorkersQuery);

        for (const healthcareWorkerDoc of healthcareWorkersSnapshot.docs) {
          const userRef = doc(db, "users", healthcareWorkerDoc.id);

          await notificationService.createNotification({
            patient_ref: patientDocRef,
            tb_code: tbCode,
            triggered_by: "system",
            notification_type: "PhaseCompleted",
            notified_user_ref: userRef,
            message: `Intensive phase completed for patient ${tbCode}. Schedule sputum re-evaluation to assess eligibility for continuation phase.`,
            status: "Unread",
          });
        }

        console.log(
          `[MedicationNotificationHandler] Handled intensive phase completion for ${tbCode}`
        );
      }
    } catch (error) {
      console.error(
        "[MedicationNotificationHandler] Error handling phase completion:",
        error
      );
    }
  }

  /**
   * Clean up event listeners
   */
  public cleanup(): void {
    console.log("[MedicationNotificationHandler] Cleaning up...");

    // Call all unsubscribers to clean up listeners
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
    this.unsubscribers = [];

    this.initialized = false;
  }
}

// Create singleton instance
export const medicationNotificationHandler =
  new MedicationNotificationHandler();
