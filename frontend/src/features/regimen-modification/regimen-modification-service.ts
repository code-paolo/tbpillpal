import { db } from "@/lib/firebase";
import {
  DocumentReference,
  Timestamp,
  doc,
  getDoc,
  writeBatch,
  collection,
  serverTimestamp,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/constants/collections";
import { sendSms } from "@/services/sms-service";
import {
  Patient,
  User,
  ReminderType,
  ReminderStatus,
  ReminderPriority,
  MonthlyCheckup,
  MedicationRefill,
  Regimen,
  TreatmentPlan,
  TreatmentProgress,
} from "@/features/common/types/models";
// Import the new SMS template
import { regimenChangedDueToAdverseReactionSms } from "@/services/sms-fixed-messages/medication-reminder-messages";
// Corrected import path for weightBasedDosingService
import { weightBasedDosingService } from "../medications/weight-based-dosing-service";
// Import medicationIntakeService
import { medicationIntakeService } from "../medication-intake/medication-intake-service";
// Import ReminderService
import { ReminderService } from "../reminders/services/reminder-service";
// Import business day functions for proper checkup scheduling
import {
  adjustToBusinessDay,
  isHolidayOrWeekend,
} from "@/utils/philippine-holidays";

/**
 * Interface for the data required to process a regimen change.
 */
export interface RegimenChangeData {
  newRegimenRef: DocumentReference;
  newRegimenName?: string;
}

/**
 * Fetches patient's contact number and first name for sending notifications.
 * @param patientRef Reference to the patient's document.
 * @returns An object with contactNumber and firstName, or null if not found.
 */
async function getPatientContactDetails(
  patientRef: DocumentReference
): Promise<{ contactNumber?: string; firstName?: string } | null> {
  try {
    const patientSnap = await getDoc(patientRef);
    if (!patientSnap.exists()) {
      console.warn(
        `[RegimenModService] Patient document ${patientRef.id} not found for SMS.`
      );
      return null;
    }
    const patientData = patientSnap.data() as Patient;

    if (!patientData.user_ref) {
      console.warn(
        `[RegimenModService] Patient ${patientRef.id} user_ref not found for SMS.`
      );
      return null;
    }

    const userSnap = await getDoc(patientData.user_ref);
    if (!userSnap.exists()) {
      console.warn(
        `[RegimenModService] User document ${patientData.user_ref.id} not found for SMS.`
      );
      return null;
    }
    const userData = userSnap.data() as User;

    return {
      contactNumber: userData.contact_number,
      firstName: userData.first_name,
    };
  } catch (error) {
    console.error(
      `[RegimenModService] Error fetching patient contact details for ${patientRef.id}:`,
      error
    );
    return null;
  }
}

/**
 * Constructs and sends an SMS notification to the patient about a regimen change due to an adverse reaction.
 * @param contactNumber The patient's contact number.
 * @param patientFirstName The patient's first name.
 * @param newRegimenName (Optional) The name of the new regimen.
 * @param triggeringAdverseReactionId ID of the AR that triggered this change (for logging).
 */
async function sendPatientRegimenChangeSms(
  contactNumber: string,
  patientFirstName: string,
  newRegimenName: string | undefined,
  triggeringAdverseReactionId: string
): Promise<void> {
  const smsMessage = regimenChangedDueToAdverseReactionSms(
    patientFirstName,
    newRegimenName
  );

  try {
    await sendSms({
      recipients: [contactNumber],
      message: smsMessage,
    });
    console.log(
      `[RegimenModService] SMS sent to patient ${patientFirstName} about regimen change due to AR ${triggeringAdverseReactionId}.`
    );
  } catch (smsError) {
    console.error(
      `[RegimenModService] Failed to send regimen change SMS to patient (AR: ${triggeringAdverseReactionId}):`,
      smsError
    );
  }
}

export const regimenModificationService = {
  async applyRegimenChangeAndNotifyPatient(
    patientRef: DocumentReference,
    tbCode: string,
    currentTreatmentPlanId: string,
    modificationData: RegimenChangeData,
    modifyingUserRef: DocumentReference,
    triggeringAdverseReactionId?: string
  ): Promise<void> {
    const batch = writeBatch(db);
    const reminderService = new ReminderService();

    let smsDetails: {
      contactNumber: string;
      firstName: string;
      newRegimenName?: string;
    } | null = null;

    try {
      console.log(
        `[RegimenModService] Starting regimen modification for P:${
          patientRef.id
        }, AR:${triggeringAdverseReactionId || "N/A"}, User:${
          modifyingUserRef.id
        }.`
      );

      const { newRegimenRef } = modificationData;
      let newRegimenName = modificationData.newRegimenName;

      const currentTreatmentPlanRef = doc(
        db,
        COLLECTIONS.TREATMENT_PLAN,
        currentTreatmentPlanId
      );
      const currentTreatmentPlanSnap = await getDoc(currentTreatmentPlanRef);
      if (!currentTreatmentPlanSnap.exists()) {
        throw new Error(
          `Current treatment plan ${currentTreatmentPlanId} not found.`
        );
      }
      const currentTreatmentPlanData =
        currentTreatmentPlanSnap.data() as TreatmentPlan;

      if (
        !currentTreatmentPlanData.start_date ||
        !(currentTreatmentPlanData.start_date instanceof Timestamp)
      ) {
        throw new Error(
          `Invalid or missing start_date in current treatment plan ${currentTreatmentPlanId}.`
        );
      }
      const treatmentPlanStartDate =
        currentTreatmentPlanData.start_date.toDate();

      // Validate current_weight
      if (
        typeof currentTreatmentPlanData.current_weight !== "number" ||
        currentTreatmentPlanData.current_weight <= 0
      ) {
        throw new Error(
          `Missing or invalid current_weight on treatment plan ${currentTreatmentPlanId}. Weight is required for dosage.`
        );
      }
      const currentWeight = currentTreatmentPlanData.current_weight;

      const newRegimenSnap = await getDoc(newRegimenRef);
      if (!newRegimenSnap.exists()) {
        throw new Error(`New regimen ${newRegimenRef.id} not found.`);
      }
      const newRegimenData = newRegimenSnap.data() as Regimen;

      if (
        !newRegimenData.recommended_duration_days ||
        newRegimenData.recommended_duration_days <= 0
      ) {
        throw new Error(
          `New regimen ${newRegimenRef.id} missing or invalid recommended_duration_days.`
        );
      }
      const newRecommendedDurationDays =
        newRegimenData.recommended_duration_days;

      // Validate intensive_phase_duration_months
      if (
        typeof newRegimenData.intensive_phase_duration_months !== "number" ||
        newRegimenData.intensive_phase_duration_months <= 0
      ) {
        throw new Error(
          `New regimen ${newRegimenRef.id} missing or invalid intensive_phase_duration_months.`
        );
      }
      const intensivePhaseDurationMonths =
        newRegimenData.intensive_phase_duration_months;

      // Validate intensive_phase_medication_name
      if (
        !newRegimenData.intensive_phase_medication_name ||
        typeof newRegimenData.intensive_phase_medication_name !== "string" ||
        newRegimenData.intensive_phase_medication_name.trim() === ""
      ) {
        throw new Error(
          `New regimen ${newRegimenRef.id} missing intensive_phase_medication_name.`
        );
      }
      const intensivePhaseMedicationName =
        newRegimenData.intensive_phase_medication_name;

      if (!newRegimenName && newRegimenData.name) {
        newRegimenName = newRegimenData.name;
      }
      console.log(
        `[RegimenModService] Plan: ${currentTreatmentPlanData.id}, New Regimen: ${newRegimenData.id}, Name: ${newRegimenName}`
      );

      const newOverallEndDate = new Date(
        currentTreatmentPlanData.start_date.toDate().getTime()
      );
      newOverallEndDate.setDate(
        currentTreatmentPlanData.start_date.toDate().getDate() +
          newRegimenData.recommended_duration_days
      );

      const isAdult = currentTreatmentPlanData.current_weight >= 25;
      const healthcareWorkerRef =
        currentTreatmentPlanData.prescribed_by as DocumentReference;
      if (!healthcareWorkerRef) {
        console.warn(
          `[RegimenModService] Healthcare worker (prescribed_by) not found on treatment plan ${currentTreatmentPlanId}. Some operations like refill/checkup scheduling might be affected or fail if it's required by called services.`
        );
      }

      const treatmentPlanUpdateData: Partial<TreatmentPlan> = {
        regimen_ref: newRegimenRef,
        end_date: Timestamp.fromDate(newOverallEndDate),
        notes: `${currentTreatmentPlanData.notes || ""} Regimen modified by ${
          modifyingUserRef.id
        } on ${new Date().toLocaleDateString()} due to ${
          triggeringAdverseReactionId
            ? `adverse reaction (${triggeringAdverseReactionId})`
            : "clinical decision"
        }. Prev: ${currentTreatmentPlanData.regimen_ref.id}. New: ${
          newRegimenRef.id
        }.`.trim(),
        updated_at: serverTimestamp() as Timestamp,
      };
      batch.update(currentTreatmentPlanRef, treatmentPlanUpdateData);

      const phasesCollectionRef = collection(db, COLLECTIONS.TREATMENT_PHASES);
      const oldPhasesQuery = query(
        phasesCollectionRef,
        where("treatment_plan_ref", "==", currentTreatmentPlanRef),
        where("treatment_status", "in", ["Ongoing", "Pending"])
      );
      const oldPhasesSnap = await getDocs(oldPhasesQuery);
      oldPhasesSnap.forEach((oldPhaseDoc) => {
        batch.update(oldPhaseDoc.ref, {
          treatment_status: "Stopped" as const,
          updated_at: serverTimestamp() as Timestamp,
        });
      });

      const newIntensivePhaseEndDate = new Date(
        currentTreatmentPlanData.start_date.toDate().getTime()
      );
      newIntensivePhaseEndDate.setMonth(
        currentTreatmentPlanData.start_date.toDate().getMonth() +
          newRegimenData.intensive_phase_duration_months
      );

      const newIntensivePhaseData = {
        treatment_plan_ref: currentTreatmentPlanRef,
        tb_code: tbCode,
        patient_ref: patientRef,
        phase_name: "Intensive" as const,
        phase_number: 1,
        start_date: Timestamp.fromDate(treatmentPlanStartDate),
        end_date: Timestamp.fromDate(newIntensivePhaseEndDate),
        treatment_status: "Ongoing" as const,
        description: `Intensive phase for ${newRegimenName} (Modified)`,
        created_at: serverTimestamp() as Timestamp,
        updated_at: serverTimestamp() as Timestamp,
      };
      const newIntensivePhaseDocRef = doc(phasesCollectionRef);
      batch.set(newIntensivePhaseDocRef, newIntensivePhaseData);

      const continuationPhaseStartDate = new Date(
        newIntensivePhaseEndDate.getTime()
      );
      continuationPhaseStartDate.setDate(
        newIntensivePhaseEndDate.getDate() + 1
      );

      const intensivePhaseDurationInDays = Math.round(
        (newIntensivePhaseEndDate.getTime() -
          currentTreatmentPlanData.start_date.toDate().getTime()) /
          (1000 * 60 * 60 * 24)
      );
      const continuationPhaseDurationInDays =
        newRegimenData.recommended_duration_days - intensivePhaseDurationInDays;

      const newContinuationPhaseEndDate = new Date(
        continuationPhaseStartDate.getTime()
      );
      if (continuationPhaseDurationInDays > 0) {
        newContinuationPhaseEndDate.setDate(
          continuationPhaseStartDate.getDate() + continuationPhaseDurationInDays
        );
      } else {
        console.warn(
          `[RegimenModService] Continuation phase for ${newRegimenName} has zero or negative duration (${continuationPhaseDurationInDays} days). Setting end date to start date. Check regimen recommended_duration_days and intensive_phase_duration_months.`
        );
        newContinuationPhaseEndDate.setTime(
          continuationPhaseStartDate.getTime()
        );
      }

      const newContinuationPhaseData = {
        treatment_plan_ref: currentTreatmentPlanRef,
        tb_code: tbCode,
        patient_ref: patientRef,
        phase_name: "Continuation" as const,
        phase_number: 2,
        start_date: Timestamp.fromDate(continuationPhaseStartDate),
        end_date: Timestamp.fromDate(newContinuationPhaseEndDate),
        treatment_status: "Pending" as const,
        description: `Continuation phase for ${newRegimenName} (Modified)`,
        created_at: serverTimestamp() as Timestamp,
        updated_at: serverTimestamp() as Timestamp,
      };
      const newContinuationPhaseDocRef = doc(phasesCollectionRef);
      batch.set(newContinuationPhaseDocRef, newContinuationPhaseData);

      if (triggeringAdverseReactionId) {
        const contactDetails = await getPatientContactDetails(patientRef);
        if (
          contactDetails &&
          contactDetails.contactNumber &&
          contactDetails.firstName
        ) {
          smsDetails = {
            contactNumber: contactDetails.contactNumber,
            firstName: contactDetails.firstName,
            newRegimenName: newRegimenName,
          };
        } else {
          console.warn(
            `[RegimenModService] Could not prepare regimen change SMS for AR ${triggeringAdverseReactionId}: Patient contact details incomplete or not found. SMS will not be sent.`
          );
        }
      }

      const newTabletCount = weightBasedDosingService.calculateDosage(
        currentTreatmentPlanData.current_weight,
        isAdult
      );
      const medicationsForNewIntensivePhase: {
        name: string;
        dosage: string;
      }[] = [
        {
          name: newRegimenData.intensive_phase_medication_name,
          dosage: `${newTabletCount} tablet(s)`,
        },
      ];

      const daysToCreateForIntensivePhase =
        intensivePhaseDurationInDays > 0 ? intensivePhaseDurationInDays : 30;
      if (intensivePhaseDurationInDays <= 0) {
        console.warn(
          `[RegimenModService] Calculated intensive phase duration is ${intensivePhaseDurationInDays} days. Creating ${daysToCreateForIntensivePhase} days of medication intakes as a fallback.`
        );
      }

      const newMedicationIntakeIds =
        await medicationIntakeService.createInitialMedicationIntakes(
          patientRef,
          tbCode,
          newIntensivePhaseDocRef,
          "Intensive",
          medicationsForNewIntensivePhase,
          newTabletCount,
          daysToCreateForIntensivePhase,
          batch
        );

      const newMedicationIntakeRefs = newMedicationIntakeIds.map((id) =>
        doc(db, COLLECTIONS.MEDICATION_INTAKES, id)
      );

      const oldRemindersQuery = query(
        collection(db, COLLECTIONS.REMINDERS),
        where("treatment_plan_ref", "==", currentTreatmentPlanRef),
        where("status", "==", "Pending")
      );
      const oldRemindersSnap = await getDocs(oldRemindersQuery);
      oldRemindersSnap.forEach((oldReminderDoc) => {
        batch.update(oldReminderDoc.ref, {
          status: "Cancelled" as ReminderStatus,
          notes: "Treatment regimen changed, reminder cancelled.",
          updated_at: serverTimestamp() as Timestamp,
        });
      });

      const intensivePhaseStartDateForReminders =
        newIntensivePhaseData.start_date.toDate();
      for (let i = 0; i < newMedicationIntakeRefs.length; i++) {
        const intakeRef = newMedicationIntakeRefs[i];
        const reminderDueDate = new Date(intensivePhaseStartDateForReminders);
        reminderDueDate.setDate(
          intensivePhaseStartDateForReminders.getDate() + i
        );
        const medicationDetail = medicationsForNewIntensivePhase[0];
        await reminderService.scheduleMedicationReminders(
          patientRef,
          tbCode,
          reminderDueDate,
          intakeRef,
          `Take ${medicationDetail.name} (${medicationDetail.dosage}) for your new regimen.`,
          "High" as ReminderPriority,
          batch
        );
      }

      const intensivePhaseActualEndDate =
        newIntensivePhaseData.end_date.toDate();
      const endOfIntensivePhaseCheckupDueDate = new Date(
        intensivePhaseActualEndDate
      );
      endOfIntensivePhaseCheckupDueDate.setDate(
        intensivePhaseActualEndDate.getDate() - 3
      );

      if (healthcareWorkerRef) {
        const monthlyCheckupsCollectionRef = collection(
          db,
          COLLECTIONS.MONTHLY_CHECKUP
        );
        const newCheckupDocRef = doc(monthlyCheckupsCollectionRef);
        const nextCheckupAutoDate = new Date(intensivePhaseActualEndDate);
        nextCheckupAutoDate.setMonth(nextCheckupAutoDate.getMonth() + 1);

        const newCheckupData: Partial<MonthlyCheckup> = {
          patient_ref: patientRef,
          tb_code: tbCode,
          healthcare_worker_ref: healthcareWorkerRef,
          treatment_plan_ref: currentTreatmentPlanRef,
          checkup_date: Timestamp.fromDate(intensivePhaseActualEndDate),
          status: "Pending",
          notes: `Scheduled checkup for end of new intensive phase (${newRegimenName}). Sputum test due.`,
          next_checkup_date: Timestamp.fromDate(nextCheckupAutoDate),
          created_at: serverTimestamp() as Timestamp,
          updated_at: serverTimestamp() as Timestamp,
        };
        batch.set(newCheckupDocRef, newCheckupData as MonthlyCheckup);

        await reminderService.scheduleCheckupReminder(
          patientRef,
          tbCode,
          endOfIntensivePhaseCheckupDueDate,
          newCheckupDocRef,
          `End-of-intensive phase checkup/sputum test for ${newRegimenName} is due around ${intensivePhaseActualEndDate.toLocaleDateString()}.`,
          "High" as ReminderPriority,
          batch
        );
      } else {
        console.warn(
          "[RegimenModService] Cannot schedule end-of-intensive-phase checkup or reminder: Healthcare worker reference missing."
        );
      }

      if (healthcareWorkerRef) {
        const medicationRefillsCollectionRef = collection(
          db,
          COLLECTIONS.MEDICATION_REFILLS
        );
        const durationInMillis =
          newOverallEndDate.getTime() -
          currentTreatmentPlanData.start_date.toDate().getTime();
        const durationInDays = durationInMillis / (1000 * 60 * 60 * 24);
        const approximateRefillMonths = Math.max(
          0,
          Math.floor(durationInDays / 28)
        );
        const numberOfRefillsToSchedule =
          approximateRefillMonths > 0 ? approximateRefillMonths - 1 : 0;

        for (let i = 0; i < numberOfRefillsToSchedule; i++) {
          const refillDate = new Date(
            currentTreatmentPlanData.start_date.toDate()
          );
          refillDate.setDate(
            currentTreatmentPlanData.start_date.toDate().getDate() +
              (i + 1) * 28
          );

          const newRefillDocRef = doc(medicationRefillsCollectionRef);
          const newRefillData: Partial<MedicationRefill> = {
            patient_ref: patientRef,
            tb_code: tbCode,
            treatment_plan_ref: currentTreatmentPlanRef,
            healthcare_worker_ref: healthcareWorkerRef,
            refill_date: Timestamp.fromDate(refillDate),
            status: "Pending" as const,
            medication_name:
              newRegimenData.name || "Patient Regimen Medications",
            dosage: "As per prescribed regimen",
            created_at: serverTimestamp() as Timestamp,
            updated_at: serverTimestamp() as Timestamp,
          };
          batch.set(newRefillDocRef, newRefillData as MedicationRefill);

          const refillReminderDueDate = new Date(refillDate);
          refillReminderDueDate.setDate(refillDate.getDate() - 3);

          await reminderService.createReminder(
            {
              patient_ref: patientRef,
              tb_code: tbCode,
              reminder_type: "PillRefill" as ReminderType,
              due_date: Timestamp.fromDate(refillReminderDueDate),
              status: "Pending" as ReminderStatus,
              priority: "Normal" as ReminderPriority,
              notes: `Medication refill for ${newRegimenName} due on ${refillDate.toLocaleDateString()}.`,
              medication_refill_ref: newRefillDocRef,
              treatment_plan_ref: currentTreatmentPlanRef,
            },
            batch
          );
        }
      } else {
        console.warn(
          "[RegimenModService] Cannot schedule medication refills or their reminders: Healthcare worker reference missing."
        );
      }

      if (healthcareWorkerRef) {
        const contPhaseStartDate = newContinuationPhaseData.start_date.toDate();
        const contPhaseEndDate = newContinuationPhaseData.end_date.toDate();

        if (continuationPhaseDurationInDays > 0) {
          let currentCheckupMonthDate = new Date(contPhaseStartDate);
          currentCheckupMonthDate.setMonth(
            currentCheckupMonthDate.getMonth() + 1
          );

          while (currentCheckupMonthDate <= contPhaseEndDate) {
            const monthlyCheckupsCollectionRef = collection(
              db,
              COLLECTIONS.MONTHLY_CHECKUP
            );
            const newContCheckupDocRef = doc(monthlyCheckupsCollectionRef);
            const nextMonthForThisCheckup = new Date(currentCheckupMonthDate);
            nextMonthForThisCheckup.setMonth(
              nextMonthForThisCheckup.getMonth() + 1
            );

            const newContCheckupData: Partial<MonthlyCheckup> = {
              patient_ref: patientRef,
              tb_code: tbCode,
              healthcare_worker_ref: healthcareWorkerRef,
              treatment_plan_ref: currentTreatmentPlanRef,
              checkup_date: Timestamp.fromDate(currentCheckupMonthDate),
              status: "Pending" as const,
              notes: `Monthly checkup for continuation phase (${newRegimenName}). Month: ${currentCheckupMonthDate.toLocaleDateString()}.`,
              next_checkup_date: Timestamp.fromDate(nextMonthForThisCheckup),
              created_at: serverTimestamp() as Timestamp,
              updated_at: serverTimestamp() as Timestamp,
            };
            batch.set(
              newContCheckupDocRef,
              newContCheckupData as MonthlyCheckup
            );

            const checkupReminderDueDate = new Date(currentCheckupMonthDate);
            checkupReminderDueDate.setDate(
              currentCheckupMonthDate.getDate() - 3
            );

            // Ensure the reminder due date is a business day
            let adjustedReminderDueDate = adjustToBusinessDay(
              checkupReminderDueDate
            );

            // If the reminder would fall on a weekend or holiday, adjust it to the previous business day
            if (isHolidayOrWeekend(adjustedReminderDueDate)) {
              // Go back to find the previous business day
              while (isHolidayOrWeekend(adjustedReminderDueDate)) {
                adjustedReminderDueDate.setDate(
                  adjustedReminderDueDate.getDate() - 1
                );
              }
              console.log(
                `Adjusted reminder due date to previous business day: ${adjustedReminderDueDate.toDateString()}`
              );
            }

            await reminderService.scheduleCheckupReminder(
              patientRef,
              tbCode,
              adjustedReminderDueDate, // Use the business day adjusted date
              newContCheckupDocRef,
              `Monthly checkup for ${newRegimenName} continuation phase is due around ${currentCheckupMonthDate.toLocaleDateString()}.`,
              "Normal" as ReminderPriority,
              batch
            );
            currentCheckupMonthDate.setMonth(
              currentCheckupMonthDate.getMonth() + 1
            );
          }
        } else {
          console.warn(
            "[RegimenModService] Continuation phase has no duration. Skipping scheduling of continuation phase monthly checkups/reminders."
          );
        }
      } else {
        console.warn(
          "[RegimenModService] Cannot schedule continuation phase checkups or their reminders: Healthcare worker reference missing."
        );
      }

      const progressCollectionRef = collection(
        db,
        COLLECTIONS.TREATMENT_PROGRESS
      );
      const progressQuery = query(
        progressCollectionRef,
        where("treatment_plan_ref", "==", currentTreatmentPlanRef)
      );
      const progressSnap = await getDocs(progressQuery);

      const treatmentProgressBase: Omit<
        TreatmentProgress,
        "id" | "created_at" | "last_updated"
      > = {
        patient_ref: patientRef,
        tb_code: tbCode,
        treatment_plan_ref: currentTreatmentPlanRef,
        current_phase: "Intensive" as const,
        total_expected_duration: newRegimenData.recommended_duration_days,
        days_completed: 0,
        adherence_rate: 0,
        weight_gain: 0,
        lab_conversion: false,
        recovery_percentage: 0,
      };

      if (!progressSnap.empty) {
        const progressDocRef = progressSnap.docs[0].ref;
        const treatmentProgressUpdateData: Partial<TreatmentProgress> = {
          ...treatmentProgressBase,
          last_updated: serverTimestamp() as Timestamp,
        };
        batch.update(progressDocRef, treatmentProgressUpdateData);
      } else {
        console.warn(
          `[RegimenModService] No TreatmentProgress document found for plan ${currentTreatmentPlanRef.id}. Creating one.`
        );
        const newProgressDocRef = doc(progressCollectionRef);
        const newTreatmentProgressData: TreatmentProgress = {
          ...treatmentProgressBase,
          created_at: serverTimestamp() as Timestamp,
          last_updated: serverTimestamp() as Timestamp,
        };
        batch.set(newProgressDocRef, newTreatmentProgressData);
      }

      const regimenModificationsCollectionRef = collection(
        db,
        COLLECTIONS.REGIMEN_MODIFICATIONS
      );
      const newRegimenModificationDocRef = doc(
        regimenModificationsCollectionRef
      );

      const regimenModificationData = {
        patient_ref: patientRef,
        tb_code: tbCode,
        previous_regimen_ref: currentTreatmentPlanData.regimen_ref,
        new_regimen_ref: newRegimenRef,
        modification_date: serverTimestamp() as Timestamp,
        reason: triggeringAdverseReactionId
          ? "Adverse Reaction"
          : "Clinical Decision",
        adverse_reaction_ref: triggeringAdverseReactionId
          ? doc(db, COLLECTIONS.ADVERSE_REACTION, triggeringAdverseReactionId)
          : null,
        modified_by_ref: modifyingUserRef,
        notes: `Regimen changed from ${
          currentTreatmentPlanData.regimen_ref?.id || "N/A"
        } to ${newRegimenRef.id}. Trigger: ${
          triggeringAdverseReactionId || "Clinical Decision"
        }. By: ${modifyingUserRef.id}.`,
        created_at: serverTimestamp() as Timestamp,
        updated_at: serverTimestamp() as Timestamp,
      };
      batch.set(newRegimenModificationDocRef, regimenModificationData);

      await batch.commit();
      console.log(
        `[RegimenModService] Batch committed successfully for P:${patientRef.id}.`
      );

      if (smsDetails && triggeringAdverseReactionId) {
        try {
          await sendPatientRegimenChangeSms(
            smsDetails.contactNumber,
            smsDetails.firstName,
            smsDetails.newRegimenName,
            triggeringAdverseReactionId
          );
        } catch (smsError) {
          console.error(
            `[RegimenModService] SMS notification failed after successful regimen modification for P:${patientRef.id}:`,
            smsError
          );
        }
      }
    } catch (error) {
      console.error(
        `[RegimenModService] CRITICAL ERROR during regimen modification for P:${patientRef.id} by U:${modifyingUserRef.id}:`,
        error
      );
      throw error;
    }
  },
};
