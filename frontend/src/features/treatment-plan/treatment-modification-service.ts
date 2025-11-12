import { db } from "@/lib/firebase";
import {
  collection,
  addDoc,
  updateDoc,
  doc,
  getDoc,
  query,
  where,
  getDocs,
  serverTimestamp,
  DocumentReference,
  Timestamp,
  writeBatch,
} from "firebase/firestore";
import { RegimenModification } from "../common/types/models";
import { notificationService } from "../../features/notifications/notification-service";
import { ReminderService } from "../../features/reminders/services/reminder-service";
import { COLLECTIONS } from "@/lib/constants/collections";
import { addDays } from "date-fns";

// Initialize the reminder service
const reminderService = new ReminderService();

/**
 * Service for handling modifications to treatment regimens
 * due to adverse events or other clinical factors
 */
export const treatmentModificationService = {
  /**
   * Modifies a treatment regimen due to adverse reactions or other clinical factors
   *
   * @param patientRef Reference to patient document
   * @param tbCode Patient TB code
   * @param treatmentPlanRef Reference to current treatment plan
   * @param modificationReason Reason for modification (e.g., "hepatotoxicity", "rash")
   * @param newRegimenRef Reference to new regimen to use
   * @param adverseReactionRef Optional reference to adverse reaction document
   * @param notes Clinical notes about modification
   * @param drugsRemoved Optional array of drugs removed from regimen
   * @param drugsAdded Optional array of drugs added to regimen
   * @param doseAdjustments Optional array of dose adjustments
   * @param durationExtended Optional extension of treatment duration in days
   */
  async modifyTreatmentRegimen(
    patientRef: DocumentReference,
    tbCode: string,
    treatmentPlanRef: DocumentReference,
    modificationReason: string,
    newRegimenRef: DocumentReference,
    healthcareWorkerRef: DocumentReference,
    adverseReactionRef: DocumentReference | null,
    notes: string,
    drugsRemoved: string[] = [],
    drugsAdded: string[] = [],
    doseAdjustments: {
      drug_name: string;
      previous_dose: string;
      new_dose: string;
    }[] = [],
    durationExtended: number = 0
  ) {
    const batch = writeBatch(db);

    try {
      // 1. Get current treatment plan
      const treatmentPlanDoc = await getDoc(treatmentPlanRef);
      if (!treatmentPlanDoc.exists()) {
        throw new Error("Treatment plan not found");
      }

      const planData = treatmentPlanDoc.data();

      // 2. Create regimen modification record
      const modificationData: Partial<RegimenModification> = {
        patient_ref: patientRef,
        tb_code: tbCode,
        previous_regimen_ref: planData.regimen_ref,
        new_regimen_ref: newRegimenRef,
        modification_reason: modificationReason,
        healthcare_worker_ref: healthcareWorkerRef,
        modification_date: Timestamp.now(),
        notes: notes,
        created_at: serverTimestamp() as any,
        updated_at: serverTimestamp() as any,
      };

      // Add optional fields if provided
      if (adverseReactionRef) {
        modificationData.adverse_reaction_ref = adverseReactionRef;
      }

      if (drugsRemoved.length > 0) {
        modificationData.drugs_removed = drugsRemoved;
      }

      if (drugsAdded.length > 0) {
        modificationData.drugs_added = drugsAdded;
      }

      if (doseAdjustments.length > 0) {
        modificationData.doses_adjusted = doseAdjustments;
      }

      if (durationExtended > 0) {
        modificationData.duration_extended = durationExtended;

        // Update treatment plan end date
        if (!(planData.end_date instanceof Timestamp)) {
          throw new Error(
            "Original plan end_date is missing or not a valid Timestamp for extending duration."
          );
        }
        const currentEndDate = planData.end_date.toDate();
        const newEndDate = addDays(currentEndDate, durationExtended);

        batch.update(treatmentPlanRef, {
          end_date: Timestamp.fromDate(newEndDate),
          updated_at: serverTimestamp(),
        });
      }

      const modificationRef = doc(collection(db, "regimen_modifications"));
      batch.set(modificationRef, modificationData);

      // 3. Update treatment plan with new regimen
      batch.update(treatmentPlanRef, {
        regimen_ref: newRegimenRef,
        notes: planData.notes
          ? `${planData.notes}\n[MODIFIED ON ${Timestamp.now()
              .toDate()
              .toLocaleDateString()}] ${notes}`
          : `[MODIFIED ON ${Timestamp.now()
              .toDate()
              .toLocaleDateString()}] ${notes}`,
        updated_at: serverTimestamp(),
      });

      // 4. Update patient treatment phase status
      batch.update(patientRef, {
        treatment_phase_status: "modified",
        monitoring_status: "adr_monitoring",
        updated_at: serverTimestamp(),
      });

      // 5. Add to patient timeline
      const timelineEntryRef = doc(
        collection(db, COLLECTIONS.PATIENT_TIMELINE)
      );
      batch.set(timelineEntryRef, {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Treatment regimen modified due to ${modificationReason}. Drugs removed: ${drugsRemoved.join(
          ", "
        )}. Drugs added: ${drugsAdded.join(", ")}.`,
        created_at: serverTimestamp(),
      });

      // Commit Firestore batch operations
      await batch.commit();

      // 6. Create notification for healthcare team
      await this.notifyRegimenModification(
        patientRef,
        tbCode,
        modificationReason
      );

      return {
        success: true,
        modificationId: modificationRef.id,
      };
    } catch (error) {
      console.error("Error modifying treatment regimen:", error);
      throw error;
    }
  },

  /**
   * Create notification for healthcare team about regimen modification
   */
  async notifyRegimenModification(
    patientRef: DocumentReference,
    tbCode: string,
    modificationReason: string
  ) {
    try {
      // Get all healthcare workers and admins
      const usersQuery = query(
        collection(db, "users"),
        where("user_type", "in", ["healthcare_worker", "admin"])
      );

      const usersSnapshot = await getDocs(usersQuery);

      if (usersSnapshot.empty) {
        console.log("No healthcare workers or admins found to notify");
        return;
      }

      // Create notifications using the notification service
      const notificationPromises = usersSnapshot.docs.map(async (userDoc) => {
        const userRef = doc(db, "users", userDoc.id);
        await notificationService.createNotification({
          patient_ref: patientRef,
          tb_code: tbCode,
          triggered_by: "system",
          notification_type: "CriticalAlert",
          notified_user_ref: userRef,
          message: `Treatment regimen modified for patient ${tbCode} due to ${modificationReason}. Additional monitoring required.`,
          status: "Unread",
        });
      });

      await Promise.all(notificationPromises);

      // Create reminder for follow-up after modification using the reminder service
      await reminderService.createReminder({
        patient_ref: patientRef,
        tb_code: tbCode,
        reminder_type: "ModificationFollowup",
        due_date: Timestamp.fromDate(
          new Date(new Date().setDate(new Date().getDate() + 7))
        ), // 1 week follow-up
        status: "Pending",
        notes: `Follow up on treatment modification due to ${modificationReason}. Assess tolerability of new regimen. [HIGH PRIORITY]`,
      });
    } catch (error) {
      console.error("Error notifying about regimen modification:", error);
    }
  },

  /**
   * Get predefined alternative regimens for common adverse reactions
   *
   * @param adverseReaction Type of adverse reaction
   * @returns Object with regimen details
   */
  getAlternativeRegimen(adverseReaction: string): {
    name: string;
    description: string;
    drugs: string[];
    notes: string;
  } {
    switch (adverseReaction.toLowerCase()) {
      case "hepatotoxicity":
        return {
          name: "RE + S (Hepatotoxicity)",
          description:
            "Rifampicin, Ethambutol + Streptomycin (Hepatic-sparing)",
          drugs: ["Rifampicin (R)", "Ethambutol (E)", "Streptomycin (S)"],
          notes:
            "Used when hepatotoxicity prevents use of Isoniazid and Pyrazinamide. May require extension of treatment duration.",
        };

      case "severe rash":
      case "stevens-johnson syndrome":
        return {
          name: "HZE + Quinolone",
          description:
            "Isoniazid, Pyrazinamide, Ethambutol + Levofloxacin (No Rifampicin)",
          drugs: [
            "Isoniazid (H)",
            "Pyrazinamide (Z)",
            "Ethambutol (E)",
            "Levofloxacin",
          ],
          notes:
            "Used when rifampicin causes severe skin reactions. Requires extended treatment duration.",
        };

      case "visual disturbance":
      case "optic neuritis":
        return {
          name: "HRZS",
          description:
            "Isoniazid, Rifampicin, Pyrazinamide + Streptomycin (No Ethambutol)",
          drugs: [
            "Isoniazid (H)",
            "Rifampicin (R)",
            "Pyrazinamide (Z)",
            "Streptomycin (S)",
          ],
          notes:
            "Used when ethambutol causes visual disturbances. Monitor hearing with streptomycin use.",
        };

      case "arthralgia":
      case "hyperuricemia":
      case "gout":
        return {
          name: "HRE",
          description: "Isoniazid, Rifampicin, Ethambutol (No Pyrazinamide)",
          drugs: ["Isoniazid (H)", "Rifampicin (R)", "Ethambutol (E)"],
          notes:
            "Used when pyrazinamide causes joint pain or gout. May require extension of treatment duration.",
        };

      case "peripheral neuropathy":
        return {
          name: "RZE + B6",
          description:
            "Rifampicin, Pyrazinamide, Ethambutol + Pyridoxine (No Isoniazid)",
          drugs: [
            "Rifampicin (R)",
            "Pyrazinamide (Z)",
            "Ethambutol (E)",
            "Pyridoxine (B6)",
          ],
          notes:
            "Used when isoniazid causes severe neuropathy despite pyridoxine. Requires extended duration.",
        };

      case "pregnancy":
        return {
          name: "HRE",
          description: "Isoniazid, Rifampicin, Ethambutol (Pregnancy-safe)",
          drugs: ["Isoniazid (H)", "Rifampicin (R)", "Ethambutol (E)"],
          notes:
            "Avoid pyrazinamide in pregnancy unless benefits outweigh risks. Add pyridoxine 50mg daily.",
        };

      case "renal impairment":
        return {
          name: "HR + E (Adjusted)",
          description: "Isoniazid, Rifampicin + Adjusted Ethambutol",
          drugs: [
            "Isoniazid (H)",
            "Rifampicin (R)",
            "Ethambutol (E) - adjusted dose",
          ],
          notes:
            "Standard doses of H and R, reduce E to 15mg/kg 3x weekly or adjust based on renal function.",
        };

      default:
        return {
          name: "Individualized regimen",
          description: "Regimen based on specific clinical situation",
          drugs: ["Consult with TB specialist"],
          notes:
            "Requires individualized approach based on specific adverse effect and patient factors.",
        };
    }
  },
};
