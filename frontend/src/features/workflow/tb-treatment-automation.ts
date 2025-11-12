import {
  DocumentReference,
  collection,
  getDocs,
  query,
  where,
  doc,
  addDoc,
  updateDoc,
  Timestamp,
  serverTimestamp,
  getDoc,
  orderBy,
  limit,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { notificationService } from "../notifications/notification-service";
// Add imports for SMS and patient notification services
import { sendSms } from "@/services/sms-service";
import { patientNotificationService } from "@/services/patient-notification-service";
// Import SMS message templates
import {
  intensivePhaseExtensionMessage,
  treatmentPlanStartMessage,
  labResultsMessage,
} from "@/services/sms-fixed-messages/messages";
import { regimenChangedDueToAdverseReactionSms } from "@/services/sms-fixed-messages/medication-reminder-messages";

/**
 * Updates medication dosage based on patient weight changes
 */
export async function updateDosageBasedOnWeight(
  patientRef: DocumentReference,
  tbCode: string,
  newWeight: number
): Promise<void> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  const { ErrorHandler } = await import("@/utilities/error-handler");

  // Get previous weight and calculate if change is significant
  const previousWeight = await getPreviousWeight(patientRef, tbCode);

  // Determine if patient is adult or pediatric
  const isAdult = await determinePatientAgeCategory(patientRef);

  // Calculate new dosage based on weight band
  const newDosage = calculateDosageForWeight(newWeight, isAdult);

  // Update all future medication intakes with new dosage
  await updateFutureMedicationDosages(patientRef, tbCode, newDosage);

  // Create notification about dosage change
  await notifyDosageChange(patientRef, tbCode, previousWeight, newWeight);

  // Send SMS notification for significant weight changes (>5kg difference)
  const weightDifference = Math.abs(newWeight - previousWeight);
  if (weightDifference >= 5 && previousWeight > 0) {
    try {
      // Get patient name for SMS
      const patientDoc = await getDoc(patientRef);
      let patientName = "Patient";

      if (patientDoc.exists()) {
        const patientData = patientDoc.data();
        const userRef = patientData.user_ref as DocumentReference;

        if (userRef) {
          const userDoc = await getDoc(userRef);
          if (userDoc.exists()) {
            const userData = userDoc.data();
            patientName = `${userData.first_name || ""} ${
              userData.last_name || ""
            }`.trim();
          }
        }
      }

      const weightChangeMessage = weightChangeNotificationMessage(
        patientName,
        tbCode,
        previousWeight,
        newWeight,
        newDosage
      );

      await sendPatientSmsNotification(
        patientRef,
        tbCode,
        weightChangeMessage,
        "WeightChange"
      );

      console.log(
        `📱 Weight change SMS sent to ${patientName} (${previousWeight}kg → ${newWeight}kg)`
      );
    } catch (smsError) {
      console.error("❌ Error sending weight change SMS:", smsError);
      // Don't fail the dosage update if SMS fails
    }
  }
}

/**
 * Evaluates if a patient should transition between treatment phases
 */
export async function evaluatePhaseTransition(
  patientRef: DocumentReference,
  tbCode: string
): Promise<{
  transitioned: boolean;
  fromPhase?: string;
  toPhase?: string;
  reason?: string;
}> {
  console.log(`🔄 Evaluating phase transition for TB code ${tbCode}`);

  // Check if patient is in intensive phase
  const currentPhase = await getCurrentPhase(patientRef, tbCode);
  console.log(`📋 Current phase: ${currentPhase}`);

  // 🔧 FIX: Check if patient should already be in continuation phase
  if (currentPhase === "Intensive") {
    // First, let's verify if there's actually an ongoing continuation phase
    // This handles cases where the database might have inconsistent phase statuses
    const { COLLECTIONS } = await import("@/lib/constants/collections");
    const continuationQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("phase_name", "==", "Continuation"),
      where("treatment_status", "==", "Ongoing"),
      limit(1)
    );

    const continuationSnapshot = await getDocs(continuationQuery);

    if (!continuationSnapshot.empty) {
      console.log(
        `🔍 Patient already has ongoing continuation phase - fixing intensive phase status`
      );

      // Mark any old intensive phases as completed
      const intensiveQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PHASES),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("phase_name", "==", "Intensive"),
        where("treatment_status", "==", "Ongoing")
      );

      const intensiveSnapshot = await getDocs(intensiveQuery);

      if (!intensiveSnapshot.empty) {
        console.log(
          `🔧 Marking ${intensiveSnapshot.docs.length} intensive phases as completed`
        );
        const updatePromises = intensiveSnapshot.docs.map((doc) =>
          updateDoc(doc.ref, {
            treatment_status: "Completed",
            updated_at: serverTimestamp(),
            completed_at: serverTimestamp(),
          })
        );
        await Promise.all(updatePromises);
        console.log(`✅ Fixed intensive phase status inconsistency`);
      }

      // Return that no transition is needed (already in continuation)
      console.log(
        `✅ Patient is already in continuation phase - no transition needed`
      );
      return { transitioned: false };
    }

    // Get latest sputum result
    const latestSputum = await getLatestSputumResult(patientRef, tbCode);
    console.log(`🧪 Latest sputum result:`, latestSputum);

    // Check if phase duration requirement met (usually 2 months)
    const phaseDurationMet = await checkPhaseDuration(patientRef, tbCode);
    console.log(`⏰ Phase duration requirement met: ${phaseDurationMet}`);

    console.log(`🎯 Phase transition conditions:`, {
      currentPhase,
      sputumIsNegative: latestSputum.isNegative,
      phaseDurationMet,
      canTransition: latestSputum.isNegative && phaseDurationMet,
    });

    if (latestSputum.isNegative && phaseDurationMet) {
      console.log(`✅ All conditions met - proceeding with phase transition`);
      // Transition to continuation phase
      const success = await createContinuationPhase(patientRef, tbCode);

      if (success) {
        // Notify healthcare workers
        await notifyPhaseTransition(patientRef, tbCode);
        console.log(`🎉 Phase transition completed successfully!`);

        return {
          transitioned: true,
          fromPhase: "Intensive",
          toPhase: "Continuation",
          reason: "Negative sputum result and 2+ months completed",
        };
      } else {
        console.log(
          `❌ Phase transition failed during createContinuationPhase`
        );
      }
    } else {
      console.log(`❌ Phase transition conditions not met:`, {
        sputumNegative: latestSputum.isNegative,
        durationMet: phaseDurationMet,
        reason: !latestSputum.isNegative
          ? "Sputum not negative"
          : "Duration requirement not met",
      });
    }
  } else if (currentPhase === "Continuation") {
    // ✨ NEW: Check for treatment completion
    console.log(`🎯 Checking for treatment completion...`);

    // Get latest sputum result
    const latestSputum = await getLatestSputumResult(patientRef, tbCode);
    console.log(`🧪 Latest sputum result for completion:`, latestSputum);

    // Check if continuation phase duration requirement met (usually 4 months total, so 6 months overall)
    const treatmentCompletionReady = await checkTreatmentCompletion(
      patientRef,
      tbCode
    );
    console.log(`⏰ Treatment completion ready: ${treatmentCompletionReady}`);

    console.log(`🎯 Treatment completion conditions:`, {
      currentPhase,
      sputumIsNegative: latestSputum.isNegative,
      treatmentCompletionReady,
      canComplete: latestSputum.isNegative && treatmentCompletionReady,
    });

    if (latestSputum.isNegative && treatmentCompletionReady) {
      console.log(
        `✅ All conditions met - proceeding with treatment completion`
      );
      // Complete treatment
      const success = await completeTreatment(patientRef, tbCode);

      if (success) {
        console.log(`🎉 Treatment completion successful!`);

        return {
          transitioned: true,
          fromPhase: "Continuation",
          toPhase: "Completed",
          reason:
            "Final negative sputum result and treatment duration completed - Patient is cured!",
        };
      } else {
        console.log(`❌ Treatment completion failed`);
      }
    } else {
      console.log(`❌ Treatment completion conditions not met:`, {
        sputumNegative: latestSputum.isNegative,
        treatmentComplete: treatmentCompletionReady,
        reason: !latestSputum.isNegative
          ? "Final sputum not negative"
          : "Treatment duration not completed",
      });
    }
  } else {
    console.log(
      `📋 Patient not in intensive or continuation phase (current: ${currentPhase}) - no transition needed`
    );
  }

  return {
    transitioned: false,
  };
}

/**
 * Monitors patient medication adherence and creates interventions as needed
 */
export async function monitorAdherence(
  patientRef: DocumentReference,
  tbCode: string
): Promise<void> {
  // Calculate recent adherence (last 14 days)
  const recentAdherence = await calculateRecentAdherence(patientRef, tbCode);

  // Check for concerning patterns
  if (recentAdherence < 80) {
    // Determine intervention level based on severity
    const interventionLevel = getInterventionLevel(recentAdherence);

    // Create appropriate notifications for healthcare workers
    await createAdherenceAlert(patientRef, tbCode, recentAdherence);

    // Schedule adherence counseling appointment
    if (interventionLevel >= 2) {
      await scheduleAdherenceCounseling(patientRef, tbCode);
    }

    // Adjust DOT frequency if needed
    if (interventionLevel >= 3) {
      await increaseDOTFrequency(patientRef, tbCode);
    }
  }
}

interface AdverseReactionAnalysis {
  severity: string;
  causativeMedication: string;
  recommendedAction: string;
}

interface TreatmentRecommendation {
  requiresDosageAdjustment: boolean;
  newDosage?: string;
  additionalMedications?: string[];
}

/**
 * Handles adverse reactions reported during treatment
 */
export async function handleAdverseReaction(
  patientRef: DocumentReference,
  tbCode: string,
  symptoms: string[]
): Promise<void> {
  // Determine severity and likely causative medication
  const analysis = analyzeAdverseReaction(symptoms);

  // For severe reactions, create urgent alerts
  if (analysis.severity === "severe") {
    await createUrgentNotification(patientRef, tbCode, analysis);

    // Send SMS notification for severe adverse reactions
    try {
      // Get patient name for SMS
      const patientDoc = await getDoc(patientRef);
      let patientName = "Patient";

      if (patientDoc.exists()) {
        const patientData = patientDoc.data();
        const userRef = patientData.user_ref as DocumentReference;

        if (userRef) {
          const userDoc = await getDoc(userRef);
          if (userDoc.exists()) {
            const userData = userDoc.data();
            patientName = `${userData.first_name || ""} ${
              userData.last_name || ""
            }`.trim();
          }
        }
      }

      const severeSideEffectMessage = `Hello ${patientName},

⚠️ URGENT: SEVERE SIDE EFFECT DETECTED

Our system has detected a severe adverse reaction to your TB medication.

IMMEDIATE ACTIONS REQUIRED:
- STOP taking your medication immediately
- Contact your healthcare worker RIGHT NOW
- Go to the nearest health facility if symptoms worsen

Reported symptoms: ${symptoms.join(", ")}
Medication suspected: ${analysis.causativeMedication}

Your safety is our priority. Please seek medical attention immediately.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;

      await sendPatientSmsNotification(
        patientRef,
        tbCode,
        severeSideEffectMessage,
        "SevereAdverseReaction"
      );
    } catch (smsError) {
      console.error("❌ Error sending severe adverse reaction SMS:", smsError);
    }
  }

  // Generate management recommendation based on type
  const recommendation = generateRecommendation(analysis);

  // Update patient's medication plan if needed
  if (recommendation.requiresDosageAdjustment) {
    await adjustMedicationPlan(patientRef, tbCode, recommendation);

    // Send SMS about regimen change if needed
    try {
      // Get patient name for SMS
      const patientDoc = await getDoc(patientRef);
      let patientName = "Patient";

      if (patientDoc.exists()) {
        const patientData = patientDoc.data();
        const userRef = patientData.user_ref as DocumentReference;

        if (userRef) {
          const userDoc = await getDoc(userRef);
          if (userDoc.exists()) {
            const userData = userDoc.data();
            patientName = `${userData.first_name || ""} ${
              userData.last_name || ""
            }`.trim();
          }
        }
      }

      const regimenChangeMessage = regimenChangedDueToAdverseReactionSms(
        patientName,
        recommendation.additionalMedications?.join(", ")
      );

      await sendPatientSmsNotification(
        patientRef,
        tbCode,
        regimenChangeMessage,
        "RegimenChange"
      );
    } catch (smsError) {
      console.error("❌ Error sending regimen change SMS:", smsError);
    }
  }

  // Schedule follow-up assessment
  await scheduleReactionFollowUp(patientRef, tbCode, analysis.severity);
}

/**
 * Processes lab results and updates treatment accordingly
 */
export async function processLabResult(
  patientRef: DocumentReference,
  tbCode: string,
  labResultSummary: string
): Promise<void> {
  try {
    if (!labResultSummary || labResultSummary.trim() === "") {
      return;
    }

    // Detect rifampicin resistance in GeneXpert results
    if (
      labResultSummary.includes(
        "MTB Detected, Rifampicin Resistance Detected"
      ) ||
      labResultSummary.includes("Rifampicin Resistance Detected")
    ) {
      console.log(
        `DR-TB detected in monthly checkup for patient ${tbCode}. Triggering DR-TB workflow.`
      );

      // Import the DR-TB workflow service to handle the detection
      const { drTbWorkflowService } = await import(
        "../lab-results/dr-tb-workflow-service"
      );

      // Process rifampicin resistance detection
      await drTbWorkflowService.processRifampicinResistance(
        patientRef,
        tbCode,
        "monthly_checkup" // Using monthly_checkup as source instead of lab result ID
      );

      // Create a notification about the DR-TB detection from monthly checkup
      await notificationService.createNotification({
        patient_ref: patientRef,
        tb_code: tbCode,
        triggered_by: "system",
        notification_type: "CriticalAlert",
        message:
          "CRITICAL: Rifampicin resistance detected in monthly checkup. DR-TB workflow initiated.",
        status: "Unread",
      });

      // Send URGENT SMS notification about DR-TB detection
      try {
        // Get patient name for SMS
        const patientDoc = await getDoc(patientRef);
        let patientName = "Patient";

        if (patientDoc.exists()) {
          const patientData = patientDoc.data();
          const userRef = patientData.user_ref as DocumentReference;

          if (userRef) {
            const userDoc = await getDoc(userRef);
            if (userDoc.exists()) {
              const userData = userDoc.data();
              patientName = `${userData.first_name || ""} ${
                userData.last_name || ""
              }`.trim();
            }
          }
        }

        const drTbDetectionMessage = `Hello ${patientName},

🚨 URGENT MEDICAL ALERT 🚨

Your recent lab test has detected DRUG-RESISTANT TB (DR-TB).

IMMEDIATE ACTIONS REQUIRED:
- Contact your healthcare worker IMMEDIATELY
- DO NOT delay - this requires specialized treatment
- Visit your health facility TODAY
- Bring this message with you

Lab Result: ${labResultSummary}
Patient ID: ${tbCode}

Drug-resistant TB is treatable but requires immediate medical attention and a different treatment plan.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;

        await sendPatientSmsNotification(
          patientRef,
          tbCode,
          drTbDetectionMessage,
          "CriticalLabResult"
        );
      } catch (smsError) {
        console.error("❌ Error sending DR-TB detection SMS:", smsError);
      }
    }

    // Process drug-sensitive TB detection
    if (
      labResultSummary.includes("MTB Detected") &&
      labResultSummary.includes("Rifampicin Resistance Not Detected")
    ) {
      // Update patient document with drug-sensitive TB status
      await updateDoc(patientRef, {
        ds_tb_status: "ds_tb_detected",
        updated_at: serverTimestamp(),
      });

      console.log(`DS-TB confirmed in monthly checkup for patient ${tbCode}`);

      // Send positive SMS notification about DS-TB confirmation
      try {
        // Get patient name for SMS
        const patientDoc = await getDoc(patientRef);
        let patientName = "Patient";

        if (patientDoc.exists()) {
          const patientData = patientDoc.data();
          const userRef = patientData.user_ref as DocumentReference;

          if (userRef) {
            const userDoc = await getDoc(userRef);
            if (userDoc.exists()) {
              const userData = userDoc.data();
              patientName = `${userData.first_name || ""} ${
                userData.last_name || ""
              }`.trim();
            }
          }
        }

        const dsTbConfirmationMessage = `Hello ${patientName},

📋 LAB RESULTS UPDATE

Your recent test confirms DRUG-SENSITIVE TB, which means your current treatment plan is working effectively.

GOOD NEWS:
- No drug resistance detected
- Your current medication regimen will continue
- This is the standard, treatable form of TB

NEXT STEPS:
- Continue taking your medication exactly as prescribed
- Attend all scheduled checkups
- Keep up the excellent progress!

Lab Result: ${labResultSummary}
Patient ID: ${tbCode}

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;

        await sendPatientSmsNotification(
          patientRef,
          tbCode,
          dsTbConfirmationMessage,
          "LabResultConfirmation"
        );
      } catch (smsError) {
        console.error("❌ Error sending DS-TB confirmation SMS:", smsError);
      }
    }

    // Additional lab result processing can be added here
  } catch (error) {
    console.error("Error processing lab result from monthly checkup:", error);
    throw error;
  }
}

/**
 * Creates a full treatment automation workflow based on a completed monthly checkup
 */
export async function processMonthlyCheckupAutomation(
  checkupId: string,
  patientRef: DocumentReference,
  tbCode: string,
  checkupData: {
    weight: number;
    side_effects: string;
    lab_results_summary: string;
    symptom_review?: string;
    adherence_check?: string;
  }
): Promise<{
  success: boolean;
  phaseTransition?: {
    transitioned: boolean;
    fromPhase?: string;
    toPhase?: string;
    reason?: string;
  };
  error?: string;
}> {
  try {
    // Run automation tasks - phase transition separately to capture result
    const [_, phaseTransitionResult] = await Promise.all([
      // Run other tasks in parallel
      Promise.all([
        // 1. Update dosage based on new weight if significant change
        updateDosageBasedOnWeight(patientRef, tbCode, checkupData.weight),

        // 3. Monitor medication adherence and create interventions as needed
        monitorAdherence(patientRef, tbCode),

        // 4. Handle any reported adverse reactions
        handleAdverseReaction(
          patientRef,
          tbCode,
          parseSymptoms(checkupData.side_effects)
        ),

        // 5. Process any new lab results
        processLabResult(patientRef, tbCode, checkupData.lab_results_summary),
      ]),

      // 2. Check if it's time to transition treatment phases (run separately to capture result)
      evaluatePhaseTransition(patientRef, tbCode),
    ]);

    // Mark checkup as processed
    await updateDoc(doc(db, "monthly_checkup", checkupId), {
      status: "Completed",
      automation_processed: true,
      automation_processed_at: serverTimestamp(),
    });

    console.log(`Successfully processed automation for checkup ${checkupId}`);

    // Send Monthly Checkup Summary SMS to patient
    try {
      // Get patient name for SMS
      const patientDoc = await getDoc(patientRef);
      let patientName = "Patient";

      if (patientDoc.exists()) {
        const patientData = patientDoc.data();
        const userRef = patientData.user_ref as DocumentReference;

        if (userRef) {
          const userDoc = await getDoc(userRef);
          if (userDoc.exists()) {
            const userData = userDoc.data();
            patientName = `${userData.first_name || ""} ${
              userData.last_name || ""
            }`.trim();
          }
        }
      }

      // Get checkup date from the checkup document
      const checkupDoc = await getDoc(doc(db, "monthly_checkup", checkupId));
      let checkupDate = new Date();

      if (checkupDoc.exists()) {
        const checkupData = checkupDoc.data();
        if (checkupData.checkup_date) {
          checkupDate = checkupData.checkup_date.toDate();
        }
      }

      const summaryMessage = monthlyCheckupSummaryMessage(
        patientName,
        tbCode,
        checkupData,
        checkupDate
      );

      await sendPatientSmsNotification(
        patientRef,
        tbCode,
        summaryMessage,
        "MonthlyCheckupSummary"
      );

      console.log(`📱 Monthly checkup summary SMS sent to ${patientName}`);
    } catch (smsError) {
      console.error("❌ Error sending monthly checkup summary SMS:", smsError);
      // Don't fail the automation if SMS fails
    }

    return {
      success: true,
      phaseTransition: phaseTransitionResult,
    };
  } catch (error) {
    console.error("Error in monthly checkup automation:", error);
    await notificationService.createNotification({
      patient_ref: patientRef,
      tb_code: tbCode,
      triggered_by: "system",
      notification_type: "SystemUpdate",
      message: `Failed to process checkup ${checkupId}. Error: ${error}`,
      status: "Unread",
    });

    return {
      success: false,
      error: String(error),
    };
  }
}

// Helper functions (placeholders - these would need to be implemented)

async function getPreviousWeight(
  patientRef: DocumentReference,
  tbCode: string
): Promise<number> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  // Use COLLECTIONS.PATIENT_WEIGHTS
  try {
    const weightsQuery = query(
      collection(db, COLLECTIONS.PATIENT_WEIGHTS),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      orderBy("created_at", "desc"),
      limit(1)
    );
    const weightsSnapshot = await getDocs(weightsQuery);
    if (!weightsSnapshot.empty) {
      const latestWeightData = weightsSnapshot.docs[0].data();
      return latestWeightData.weight as number;
    }
  } catch (error) {
    console.error("Error fetching previous weight:", error);
  }
  return 0; // Default or indicate not found
}

async function determinePatientAgeCategory(
  patientRef: DocumentReference
): Promise<boolean> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  // Use COLLECTIONS.PATIENTS, COLLECTIONS.USERS
  try {
    // Get patient document
    const patientDoc = await getDoc(patientRef);
    if (!patientDoc.exists()) return true; // Default to adult if patient not found

    const patientData = patientDoc.data();
    const userRef = patientData.user_ref as DocumentReference;

    // Get user document to access birth_date
    if (userRef) {
      const userDoc = await getDoc(userRef);
      if (userDoc.exists()) {
        const userData = userDoc.data();
        // Safely access birth_date with type checking
        if (userData && userData.birth_date) {
          const birthDate = userData.birth_date.toDate();
          const age = calculateAge(birthDate);
          return age >= 18; // Return true for adult, false for pediatric
        }
      }
    }

    // Default to adult if we can't determine age
    return true;
  } catch (error) {
    console.error("Error determining patient age category:", error);
    return true; // Default to adult on error
  }
}

function calculateAge(birthDate: Date): number {
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getDate() < birthDate.getDate())
  ) {
    age--;
  }

  return age;
}

function calculateDosageForWeight(weight: number, isAdult: boolean): string {
  // Implementation would go here - calculate appropriate dosage
  if (!isAdult) {
    // Pediatric dosing
    if (weight < 5) return "Consult specialist";
    if (weight < 8) return "1/2 tablet";
    if (weight < 15) return "1 tablet";
    if (weight < 25) return "2 tablets";
    if (weight < 35) return "3 tablets";
    return "4 tablets";
  } else {
    // Adult dosing - often fixed but can vary by weight bands
    if (weight < 35) return "2 tablets";
    if (weight < 50) return "3 tablets";
    return "4 tablets";
  }
}

async function updateFutureMedicationDosages(
  patientRef: DocumentReference,
  tbCode: string,
  newDosage: string
): Promise<void> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  // Use COLLECTIONS.MEDICATION_INTAKES
  // Implementation would go here - update future medication intakes
  const now = new Date();

  try {
    const intakesQuery = query(
      collection(db, COLLECTIONS.MEDICATION_INTAKES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("intake_time", ">=", Timestamp.fromDate(now)),
      where("adherence_status", "==", "Pending")
    );

    const snapshot = await getDocs(intakesQuery);

    // Update each future intake with new dosage
    const updates = snapshot.docs.map((doc) =>
      updateDoc(doc.ref, { dosage: newDosage })
    );

    await Promise.all(updates);
    console.log(
      `Updated ${updates.length} future medication intakes with new dosage: ${newDosage}`
    );
  } catch (error) {
    console.error("Error updating future medication dosages:", error);
    throw error;
  }
}

async function notifyDosageChange(
  patientRef: DocumentReference,
  tbCode: string,
  previousWeight: number,
  newWeight: number
): Promise<void> {
  try {
    // Get patient details for the notification
    const patientDoc = await getDoc(patientRef);
    if (!patientDoc.exists()) return;

    const patientData = patientDoc.data();
    const userRef = patientData.user_ref as DocumentReference;

    // Get user details
    const userDoc = await getDoc(userRef);
    if (!userDoc.exists()) return;

    const userData = userDoc.data();
    const patientName = `${userData.first_name || ""} ${
      userData.last_name || ""
    }`.trim();

    // Create notification with proper structure
    await notificationService.createNotification({
      patient_ref: patientRef,
      tb_code: tbCode,
      triggered_by: "system",
      notification_type: "WeightBandChange",
      message: `${patientName}'s weight changed from ${previousWeight}kg to ${newWeight}kg. Medication dosage has been adjusted.`,
      status: "Unread",
    });

    console.log(
      `Dosage change notification created for patient ${patientRef.id}`
    );
  } catch (error) {
    console.error("Error creating dosage change notification:", error);
  }
}

/**
 * Gets the latest sputum test result for a patient
 * This was previously a placeholder function
 */
async function getLatestSputumResult(
  patientRef: DocumentReference,
  tbCode: string
): Promise<{ isNegative: boolean; resultDate?: Date; resultValue?: string }> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  const { ErrorHandler } = await import("@/utilities/error-handler");

  try {
    console.log(`🔍 Getting sputum result for TB code ${tbCode}`);

    // First, check lab_results collection for dedicated sputum test records
    const labResultsQuery = query(
      collection(db, COLLECTIONS.LAB_RESULTS),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("test_type", "==", "Sputum"),
      orderBy("test_date", "desc"),
      limit(1)
    );

    const labResultsSnapshot = await getDocs(labResultsQuery);
    let latestLabResult = null;
    let latestLabDate = null;

    if (!labResultsSnapshot.empty) {
      const labData = labResultsSnapshot.docs[0].data();
      latestLabResult = labData.result;
      latestLabDate = labData.test_date?.toDate();
      console.log(
        `📋 Found lab result: "${latestLabResult}" from ${latestLabDate?.toISOString()}`
      );
    }

    // Also check monthly checkup records for sputum results
    const monthlyCheckupQuery = query(
      collection(db, COLLECTIONS.MONTHLY_CHECKUP),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      orderBy("checkup_date", "desc"),
      limit(5) // Check last 5 checkups for sputum results
    );

    const monthlyCheckupSnapshot = await getDocs(monthlyCheckupQuery);
    let latestCheckupResult = null;
    let latestCheckupDate = null;

    if (!monthlyCheckupSnapshot.empty) {
      console.log(
        `📅 Checking ${monthlyCheckupSnapshot.docs.length} recent checkups for sputum results`
      );
      // Look through recent checkups for sputum results
      for (const checkupDoc of monthlyCheckupSnapshot.docs) {
        const checkupData = checkupDoc.data();
        const labResultsSummary = checkupData.lab_results_summary || "";
        const labsRequested = checkupData.labs_requested?.toLowerCase() || "";

        console.log(
          `📅 Checkup ${checkupDoc.id}: labs_requested="${labsRequested}", lab_results_summary="${labResultsSummary}"`
        );

        // Check if this checkup included a sputum test
        if (
          labsRequested.includes("sputum") &&
          labResultsSummary &&
          labResultsSummary !== "pending"
        ) {
          latestCheckupResult = labResultsSummary;
          latestCheckupDate = checkupData.checkup_date?.toDate();
          console.log(
            `📅 Found checkup sputum result: "${latestCheckupResult}" from ${latestCheckupDate?.toISOString()}`
          );
          break; // Use the most recent one
        }
      }
    }

    // Use the most recent result (compare dates if both exist)
    let finalResult = null;
    let finalDate = null;

    if (latestLabResult && latestCheckupResult) {
      // Compare dates to use the most recent
      if (latestLabDate && latestCheckupDate) {
        if (latestLabDate >= latestCheckupDate) {
          finalResult = latestLabResult;
          finalDate = latestLabDate;
          console.log(`🏆 Using lab result (more recent): "${finalResult}"`);
        } else {
          finalResult = latestCheckupResult;
          finalDate = latestCheckupDate;
          console.log(
            `🏆 Using checkup result (more recent): "${finalResult}"`
          );
        }
      } else if (latestLabDate) {
        finalResult = latestLabResult;
        finalDate = latestLabDate;
        console.log(`🏆 Using lab result (has date): "${finalResult}"`);
      } else {
        finalResult = latestCheckupResult;
        finalDate = latestCheckupDate;
        console.log(`🏆 Using checkup result (has date): "${finalResult}"`);
      }
    } else if (latestLabResult) {
      finalResult = latestLabResult;
      finalDate = latestLabDate;
      console.log(`🏆 Using lab result (only option): "${finalResult}"`);
    } else if (latestCheckupResult) {
      finalResult = latestCheckupResult;
      finalDate = latestCheckupDate;
      console.log(`🏆 Using checkup result (only option): "${finalResult}"`);
    }

    if (!finalResult) {
      // No sputum results found in either location
      console.log(
        `❌ No sputum results found for TB code ${tbCode} in lab_results or monthly_checkup collections`
      );
      return { isNegative: false };
    }

    // Parse the result - handle various formats from both lab results and monthly checkups
    const resultValue = finalResult.toLowerCase();
    console.log(`🔍 Analyzing result: "${finalResult}" -> "${resultValue}"`);

    // First check for explicit negative indicators - match logic from lab-results-form
    const negativeIndicators = [
      "negative",
      "no afb seen",
      "afb not seen",
      "no acid fast bacilli",
      "smear negative",
      "mtb not detected",
    ];

    // If any negative indicator is found, it's definitely negative
    const isNegative = negativeIndicators.some((indicator) =>
      resultValue.includes(indicator)
    );

    console.log(`🎯 Final analysis for TB code ${tbCode}:`, {
      originalResult: finalResult,
      lowercaseResult: resultValue,
      negativeIndicatorsDetected:
        negativeIndicators
          .filter((indicator) => resultValue.includes(indicator))
          .join(", ") || "None",
      finalIsNegative: isNegative,
    });

    return {
      isNegative,
      resultDate: finalDate,
      resultValue: finalResult,
    };
  } catch (error) {
    // Use the error handler for consistent error handling
    ErrorHandler.logError(error, {
      category: "lab_results",
      message: "Error retrieving latest sputum result",
      patientId: patientRef.id,
      tbCode,
    });
    // Default to positive (safer assumption for TB treatment)
    console.error(
      `❌ Error getting sputum result for TB code ${tbCode}:`,
      error
    );
    return { isNegative: false };
  }
}

/**
 * Gets the current treatment phase for a patient
 * This was previously a placeholder function
 */
async function getCurrentPhase(
  patientRef: DocumentReference,
  tbCode: string
): Promise<"Intensive" | "Continuation" | "Completed" | "Not Started"> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  // Use COLLECTIONS.TREATMENT_PHASES
  try {
    // Query for all ongoing phases to check for inconsistencies
    const phasesQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("treatment_status", "==", "Ongoing")
    );

    const querySnapshot = await getDocs(phasesQuery);

    if (querySnapshot.empty) {
      // No ongoing phase found, check if treatment is completed
      const completedPhasesQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PHASES),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("treatment_status", "==", "Completed"),
        orderBy("created_at", "desc"),
        limit(1)
      );

      const completedSnapshot = await getDocs(completedPhasesQuery);

      if (!completedSnapshot.empty) {
        const latestCompletedPhase = completedSnapshot.docs[0].data();
        // If the latest completed phase is Continuation, treatment is fully completed
        if (latestCompletedPhase.phase_name === "Continuation") {
          return "Completed";
        }
      }

      return "Not Started";
    }

    // 🔧 FIX: Handle multiple ongoing phases (data inconsistency)
    if (querySnapshot.docs.length > 1) {
      console.log(
        `⚠️ Found ${querySnapshot.docs.length} ongoing phases for TB ${tbCode} - fixing inconsistency`
      );

      const phases = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ref: doc.ref,
        data: doc.data(),
      }));

      // Check if there's a continuation phase among them
      const continuationPhase = phases.find(
        (phase) => phase.data.phase_name === "Continuation"
      );
      const intensivePhases = phases.filter(
        (phase) => phase.data.phase_name === "Intensive"
      );

      if (continuationPhase && intensivePhases.length > 0) {
        console.log(
          `🔧 Found both intensive and continuation phases ongoing - completing intensive phases`
        );

        // Mark all intensive phases as completed
        const updatePromises = intensivePhases.map((phase) =>
          updateDoc(phase.ref, {
            treatment_status: "Completed",
            updated_at: serverTimestamp(),
            completed_at: serverTimestamp(),
          })
        );
        await Promise.all(updatePromises);

        console.log(
          `✅ Marked ${intensivePhases.length} intensive phases as completed`
        );
        console.log(
          `📋 Found active phase: ${continuationPhase.data.phase_name} with status: ${continuationPhase.data.treatment_status}`
        );

        return "Continuation";
      }
    }

    // Use the most recent phase (or only phase if just one)
    const activePhase = querySnapshot.docs[0].data();
    console.log(
      `📋 Found active phase: ${activePhase.phase_name} with status: ${activePhase.treatment_status}`
    );

    // Return the active phase name
    return activePhase.phase_name as "Intensive" | "Continuation";
  } catch (error) {
    // Use the error handler for consistent error handling
    const { ErrorHandler } = await import("@/utilities/error-handler");
    ErrorHandler.logError(error, {
      category: "treatment",
      message: "Error retrieving current treatment phase",
      patientId: patientRef.id,
      tbCode,
    });
    // Default to Not Started as a safe fallback
    return "Not Started";
  }
}

/**
 * Checks if the duration requirement for the current phase has been met
 * This was previously a placeholder function
 */
async function checkPhaseDuration(
  patientRef: DocumentReference,
  tbCode: string
): Promise<boolean> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  // Use COLLECTIONS.TREATMENT_PHASES
  try {
    // Get the current phase
    const currentPhase = await getCurrentPhase(patientRef, tbCode);

    if (currentPhase !== "Intensive" && currentPhase !== "Continuation") {
      return false;
    }

    // Query the current treatment phase
    const phasesQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("phase_name", "==", currentPhase),
      orderBy("created_at", "desc"),
      limit(1)
    );

    const querySnapshot = await getDocs(phasesQuery);

    if (querySnapshot.empty) {
      return false;
    }

    const phaseData = querySnapshot.docs[0].data();

    // Get start date and planned end date
    const startDate = phaseData.start_date?.toDate();
    const endDate = phaseData.end_date?.toDate();

    if (!startDate || !endDate) {
      return false;
    }

    // Check if current date is past or equal to the planned end date
    const currentDate = new Date();
    return currentDate >= endDate;
  } catch (error) {
    // Use the error handler for consistent error handling
    const { ErrorHandler } = await import("@/utilities/error-handler");
    ErrorHandler.logError(error, {
      category: "treatment",
      message: "Error checking phase duration",
      patientId: patientRef.id,
      tbCode,
    });
    // Default to false as a safe fallback
    return false;
  }
}

/**
 * Activates the existing pending continuation phase after intensive phase completion
 * Fixed: No longer creates duplicates, properly activates existing "Pending" phase
 */
async function createContinuationPhase(
  patientRef: DocumentReference,
  tbCode: string
): Promise<boolean> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  const { ErrorHandler } = await import("@/utilities/error-handler");

  try {
    console.log(`🔄 Transitioning to continuation phase for TB code ${tbCode}`);

    // First get the treatment plan reference
    const plansQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("status", "==", "Ongoing"),
      limit(1)
    );

    const plansSnapshot = await getDocs(plansQuery);

    if (plansSnapshot.empty) {
      throw new Error(`No active treatment plan found for TB code ${tbCode}`);
    }

    const planDoc = plansSnapshot.docs[0];
    const planRef = doc(db, COLLECTIONS.TREATMENT_PLAN, planDoc.id);
    const planData = planDoc.data();

    // 1. Mark intensive phase as completed
    const intensivePhaseQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("phase_name", "==", "Intensive"),
      where("treatment_plan_ref", "==", planRef),
      where("treatment_status", "==", "Ongoing"),
      limit(1)
    );

    const intensiveSnapshot = await getDocs(intensivePhaseQuery);

    if (intensiveSnapshot.empty) {
      throw new Error(`No ongoing intensive phase found for TB code ${tbCode}`);
    }

    await updateDoc(intensiveSnapshot.docs[0].ref, {
      treatment_status: "Completed",
      updated_at: serverTimestamp(),
      completed_at: serverTimestamp(),
    });

    console.log(`✅ Intensive phase marked as completed`);

    // 2. Activate the existing "Pending" continuation phase
    const continuationPhaseQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("phase_name", "==", "Continuation"),
      where("treatment_plan_ref", "==", planRef),
      where("treatment_status", "==", "Pending"),
      limit(1)
    );

    const continuationSnapshot = await getDocs(continuationPhaseQuery);

    if (continuationSnapshot.empty) {
      // This should not happen if treatment plan was created properly
      console.error(
        `❌ No pending continuation phase found for TB code ${tbCode}`
      );
      throw new Error(
        `No pending continuation phase found for TB code ${tbCode}. Treatment plan may be corrupted.`
      );
    }

    const continuationPhaseRef = continuationSnapshot.docs[0].ref;
    const continuationPhaseData = continuationSnapshot.docs[0].data();

    // Activate the continuation phase
    await updateDoc(continuationPhaseRef, {
      treatment_status: "Ongoing",
      updated_at: serverTimestamp(),
      activated_at: serverTimestamp(),
    });

    console.log(`✅ Continuation phase activated successfully`);

    // 3. ✨ CRITICAL FIX: Generate continuation phase medication intakes and reminders
    console.log(`💊 Generating continuation phase medication intakes...`);

    // Get patient weight for dosing calculation
    const { weightBasedDosingService } = await import(
      "../medications/weight-based-dosing-service"
    );
    const { getStandardizedDosing } = await import(
      "../treatment-plan/treatment-plan-service"
    );

    // Get patient weight
    let currentWeight = 50; // Default fallback
    try {
      const weightQuery = query(
        collection(db, "patient_weights"),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "desc"),
        limit(1)
      );
      const weightSnapshot = await getDocs(weightQuery);
      if (!weightSnapshot.empty) {
        currentWeight = weightSnapshot.docs[0].data().weight;
        console.log(`📊 Using current weight: ${currentWeight}kg`);
      }
    } catch (error) {
      console.warn(
        `⚠️ Could not fetch weight, using default: ${currentWeight}kg`
      );
    }

    // Calculate continuation dosing
    const continuationDosing = getStandardizedDosing(
      currentWeight,
      "continuation"
    );

    // Get continuation phase dates
    const continuationStartDate =
      continuationPhaseData.start_date?.toDate() || new Date();
    const continuationEndDate =
      continuationPhaseData.end_date?.toDate() ||
      (() => {
        const endDate = new Date(continuationStartDate);
        endDate.setMonth(endDate.getMonth() + 4); // Default 4 months
        return endDate;
      })();

    const { differenceInDays } = await import("date-fns");
    const continuationDurationDays =
      differenceInDays(continuationEndDate, continuationStartDate) + 1;

    console.log(
      `📅 Continuation phase: ${continuationStartDate.toISOString()} to ${continuationEndDate.toISOString()}`
    );
    console.log(`🔢 Duration: ${continuationDurationDays} days`);

    // Get the highest day number from existing intakes to continue numbering
    const existingIntakesQuery = query(
      collection(db, COLLECTIONS.MEDICATION_INTAKES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      orderBy("day_number", "desc"),
      limit(1)
    );
    const existingIntakesSnapshot = await getDocs(existingIntakesQuery);

    let startingDayNumber = 1;
    if (!existingIntakesSnapshot.empty) {
      const lastDayNumber =
        existingIntakesSnapshot.docs[0].data().day_number || 0;
      startingDayNumber = lastDayNumber + 1;
      console.log(`🔢 Continuing from day number: ${startingDayNumber}`);
    }

    // Generate continuation medications for each day
    const continuationIntakes = [];
    const continuationMedicationsToCreate = continuationDosing.medications.map(
      (med: any) => ({
        name: med.name,
        dosage: med.dosage,
        tablets_per_dose: med.tablets_per_dose,
        formulation: continuationDosing.formulation,
        weight_band: continuationDosing.weightBand,
        is_adult_dosing: continuationDosing.isAdult,
      })
    );

    for (let i = 0; i < continuationDurationDays; i++) {
      const intakeDate = new Date(continuationStartDate);
      intakeDate.setDate(continuationStartDate.getDate() + i);
      intakeDate.setHours(8, 0, 0, 0); // 8 AM default

      const intakeTimestamp = Timestamp.fromDate(intakeDate);
      const intakeEndTimestamp = Timestamp.fromDate(
        new Date(intakeDate.getTime() + 60 * 60 * 1000) // 1 hour window
      );

      const medicationDetail = continuationMedicationsToCreate[0] || {
        name: "FDC",
        dosage: `${continuationDosing.tabletCount} tablet(s)`,
      };

      const intakeData = {
        patient_ref: patientRef,
        tb_code: tbCode,
        treatment_phase_ref: continuationPhaseRef,
        medication_name: medicationDetail.name,
        dosage: medicationDetail.dosage,
        intake_time: intakeTimestamp,
        intake_time_end: intakeEndTimestamp,
        adherence_status: "Pending",
        video_url: null,
        recorded_by: null,
        day_number: startingDayNumber + i,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };

      try {
        const docRef = await addDoc(
          collection(db, COLLECTIONS.MEDICATION_INTAKES),
          intakeData
        );
        continuationIntakes.push({
          id: docRef.id,
          intake_time: intakeTimestamp,
          day_number: startingDayNumber + i,
        });

        // Add a small delay to avoid hitting rate limits
        if (i % 50 === 0 && i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      } catch (error) {
        console.error(
          `Error creating continuation intake for day ${
            startingDayNumber + i
          }:`,
          error
        );
      }
    }

    console.log(
      `✅ Created ${continuationIntakes.length} continuation phase medication intakes`
    );

    // 4. Create reminders for continuation phase medications using individual operations
    console.log("📱 Creating reminders for continuation phase medications...");

    const { ReminderService } = await import(
      "../reminders/services/reminder-service"
    );
    const reminderService = new ReminderService();

    for (let i = 0; i < continuationIntakes.length; i++) {
      const intake = continuationIntakes[i];
      try {
        await reminderService.createReminder({
          patient_ref: patientRef,
          tb_code: tbCode,
          reminder_type: "Medication",
          due_date: intake.intake_time,
          status: "Pending",
          priority: "High",
          notes: `Continuation phase medication for day ${intake.day_number}`,
          medication_intake_ref: doc(
            db,
            COLLECTIONS.MEDICATION_INTAKES,
            intake.id
          ),
          linked_table: COLLECTIONS.MEDICATION_INTAKES,
          linked_id: intake.id,
        });

        // Add a small delay to avoid hitting rate limits
        if (i % 50 === 0 && i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      } catch (error) {
        console.error(
          `Error creating reminder for continuation intake ${intake.id}:`,
          error
        );
      }
    }
    console.log("✅ Created reminders for continuation phase medications");

    // 5. Add to patient timeline
    await addDoc(collection(db, COLLECTIONS.PATIENT_TIMELINE), {
      patient_ref: patientRef,
      tb_code: tbCode,
      info: `Transitioned to continuation phase after successful intensive phase completion. Sputum conversion confirmed. Generated ${continuationIntakes.length} medication intakes for continuation phase.`,
      created_at: serverTimestamp(),
    });

    // 6. Log the phase transition details
    const phaseStartDate = continuationPhaseData.start_date?.toDate();
    const phaseEndDate = continuationPhaseData.end_date?.toDate();

    console.log(`📊 Phase Transition Summary:`, {
      tbCode,
      intensivePhaseCompleted: true,
      continuationPhaseStarted: true,
      continuationPhaseId: continuationPhaseRef.id,
      plannedStartDate: phaseStartDate?.toISOString(),
      plannedEndDate: phaseEndDate?.toISOString(),
      medicationIntakesGenerated: continuationIntakes.length,
      remindersCreated: continuationIntakes.length,
    });

    // 7. Send SMS notification about phase transition
    try {
      // Get patient name for SMS
      const patientDoc = await getDoc(patientRef);
      let patientName = "Patient";

      if (patientDoc.exists()) {
        const patientData = patientDoc.data();
        const userRef = patientData.user_ref as DocumentReference;

        if (userRef) {
          const userDoc = await getDoc(userRef);
          if (userDoc.exists()) {
            const userData = userDoc.data();
            patientName = `${userData.first_name || ""} ${
              userData.last_name || ""
            }`.trim();
          }
        }
      }

      await sendPatientSmsNotification(
        patientRef,
        tbCode,
        phaseTransitionToContinuationMessage(patientName, tbCode),
        "PhaseTransition"
      );
    } catch (smsError) {
      console.error("❌ Error sending phase transition SMS:", smsError);
      // Don't fail the entire phase transition if SMS fails
    }

    return true;
  } catch (error) {
    console.error(`❌ Error in phase transition for TB code ${tbCode}:`, error);

    // Use the error handler for consistent error handling
    await ErrorHandler.handleCriticalError(error, {
      category: "treatment",
      message: "Error transitioning to continuation phase",
      patientId: patientRef.id,
      tbCode,
    });
    return false;
  }
}

/**
 * Updates the medication regimen, typically when transitioning from intensive to continuation phase
 * This was previously a placeholder function
 */
async function updateMedicationRegimen(
  patientRef: DocumentReference,
  tbCode: string,
  newRegimen: string
): Promise<boolean> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  // Use COLLECTIONS.TREATMENT_PLAN, COLLECTIONS.MEDICATION_INTAKES
  const { ErrorHandler } = await import("@/utilities/error-handler");

  try {
    // Get the treatment plan
    const plansQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("status", "==", "Ongoing"),
      limit(1)
    );

    const plansSnapshot = await getDocs(plansQuery);

    if (plansSnapshot.empty) {
      throw new Error(`No active treatment plan found for TB code ${tbCode}`);
    }

    const planDoc = plansSnapshot.docs[0];
    const planRef = doc(db, COLLECTIONS.TREATMENT_PLAN, planDoc.id);

    // Update the treatment plan with new regimen info
    await updateDoc(planRef, {
      current_regimen: newRegimen,
      updated_at: serverTimestamp(),
    });

    // Cancel all future medication intakes from the previous regimen
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get future medication intakes
    const intakesQuery = query(
      collection(db, COLLECTIONS.MEDICATION_INTAKES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("intake_time", ">=", today),
      where("adherence_status", "==", "Pending")
    );

    const intakesSnapshot = await getDocs(intakesQuery);

    // Cancel old intakes
    const cancelPromises = intakesSnapshot.docs.map((doc) =>
      updateDoc(doc.ref, {
        adherence_status: "Cancelled",
        notes: `Cancelled due to regimen change to ${newRegimen}`,
        updated_at: serverTimestamp(),
      })
    );

    await Promise.all(cancelPromises);

    // Cancel old reminders
    const remindersQuery = query(
      collection(db, COLLECTIONS.REMINDERS),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("reminder_type", "==", "Medication"),
      where("due_date", ">=", today),
      where("status", "==", "Pending")
    );

    const remindersSnapshot = await getDocs(remindersQuery);

    const cancelReminderPromises = remindersSnapshot.docs.map((doc) =>
      updateDoc(doc.ref, {
        status: "Cancelled",
        notes: `Cancelled due to regimen change to ${newRegimen}`,
        updated_at: serverTimestamp(),
      })
    );

    await Promise.all(cancelReminderPromises);

    // Create new medication intakes based on the new regimen
    // (This should ideally call a separate function to schedule the new regimen)

    // Add to patient timeline
    await addDoc(collection(db, COLLECTIONS.PATIENT_TIMELINE), {
      patient_ref: patientRef,
      tb_code: tbCode,
      info: `Medication regimen updated from HRZE to ${newRegimen}`,
      created_at: serverTimestamp(),
    });

    return true;
  } catch (error) {
    // Use the error handler for consistent error handling
    await ErrorHandler.handleCriticalError(error, {
      category: "treatment",
      message: "Error updating medication regimen",
      patientId: patientRef.id,
      tbCode,
    });
    return false;
  }
}

/**
 * Notifies healthcare workers about phase transition
 * This was previously a placeholder function
 */
async function notifyPhaseTransition(
  patientRef: DocumentReference,
  tbCode: string
): Promise<boolean> {
  let ErrorHandler: any; // Declare with wider scope
  try {
    // Import the needed constants and utilities
    const { COLLECTIONS } = await import("@/lib/constants/collections");
    // Assign to the outer-scoped ErrorHandler
    ErrorHandler = (await import("@/utilities/error-handler")).ErrorHandler;

    // Get patient details for the notification
    const patientDoc = await getDoc(patientRef);

    if (!patientDoc.exists()) {
      throw new Error(`Patient with ID ${patientRef.id} not found`);
    }

    const patientData = patientDoc.data();
    const patientName = `${patientData.first_name || ""} ${
      patientData.last_name || ""
    }`.trim();

    const hcwQuery = query(collection(db, COLLECTIONS.HEALTHCARE_WORKER));

    const hcwSnapshot = await getDocs(hcwQuery);

    if (hcwSnapshot.empty) {
      throw new Error("No healthcare workers found to notify");
    }

    const notificationPromises = hcwSnapshot.docs.map(async (hcwDoc) => {
      const hcwData = hcwDoc.data();

      if (!hcwData.user_ref) return;

      return addDoc(collection(db, COLLECTIONS.NOTIFICATIONS), {
        patient_ref: patientRef,
        tb_code: tbCode,
        triggered_by: "system",
        notification_type: "PhaseTransition",
        notified_user_ref: hcwData.user_ref,
        message: `Patient ${patientName} (TB-${tbCode}) has completed the intensive phase and transitioned to the continuation phase.`,
        status: "Unread",
        created_at: serverTimestamp(),
      });
    });

    await Promise.all(notificationPromises.filter(Boolean));

    return true;
  } catch (error) {
    // Ensure ErrorHandler is available here, potentially re-import if it was not assigned due to an error before its assignment line
    if (!ErrorHandler) {
      try {
        ErrorHandler = (await import("@/utilities/error-handler")).ErrorHandler;
      } catch (importError) {
        console.error(
          "Failed to import ErrorHandler in catch block:",
          importError
        );
        // Fallback or re-throw original error if ErrorHandler cannot be loaded
        throw error;
      }
    }
    ErrorHandler.logError(error, {
      category: "notification",
      message: "Error notifying about phase transition",
      patientId: patientRef.id,
      tbCode,
    });
    return false;
  }
}

async function calculateRecentAdherence(
  patientRef: DocumentReference,
  tbCode: string
) {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  // Use COLLECTIONS.MEDICATION_INTAKES
  return 100; // Placeholder
}

function getInterventionLevel(adherenceRate: number) {
  return 0; // Placeholder
}

/**
 * SMS message template for adherence concerns
 */
function adherenceConcernMessage(
  patientName: string,
  tbCode: string,
  adherenceRate: number
): string {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  let urgencyLevel = "IMPORTANT";
  let actionText = "Please improve your medication adherence";

  if (adherenceRate < 60) {
    urgencyLevel = "URGENT";
    actionText = "IMMEDIATE ACTION REQUIRED - Contact your healthcare worker";
  } else if (adherenceRate < 70) {
    urgencyLevel = "CRITICAL";
    actionText = "Please contact your healthcare worker soon";
  }

  return `${greeting} ${patientName},

⚠️ ${urgencyLevel}: MEDICATION ADHERENCE CONCERN

Our system shows your medication adherence rate has dropped to ${adherenceRate.toFixed(
    1
  )}% over the last 14 days.

WHY THIS MATTERS:
- TB treatment requires consistent daily medication
- Missing doses can lead to drug resistance
- Your recovery depends on taking all prescribed doses

IMMEDIATE ACTIONS:
- ${actionText}
- Review your medication schedule in TBPillPal app
- Set up additional reminders if needed
- Discuss any challenges with your healthcare worker

Patient ID: ${tbCode}

We're here to help you succeed in your treatment!

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
}

async function createAdherenceAlert(
  patientRef: DocumentReference,
  tbCode: string,
  adherenceRate: number
) {
  try {
    // Create notification with valid type
    await notificationService.createNotification({
      patient_ref: patientRef,
      tb_code: tbCode,
      triggered_by: "system",
      notification_type: "AdherenceIssue",
      message: `Patient adherence rate is ${adherenceRate.toFixed(
        1
      )}% over the last 14 days.`,
      status: "Unread",
    });

    // Send SMS notification for adherence concerns
    try {
      // Get patient name for SMS
      const patientDoc = await getDoc(patientRef);
      let patientName = "Patient";

      if (patientDoc.exists()) {
        const patientData = patientDoc.data();
        const userRef = patientData.user_ref as DocumentReference;

        if (userRef) {
          const userDoc = await getDoc(userRef);
          if (userDoc.exists()) {
            const userData = userDoc.data();
            patientName = `${userData.first_name || ""} ${
              userData.last_name || ""
            }`.trim();
          }
        }
      }

      const adherenceMessage = adherenceConcernMessage(
        patientName,
        tbCode,
        adherenceRate
      );

      await sendPatientSmsNotification(
        patientRef,
        tbCode,
        adherenceMessage,
        "AdherenceConcern"
      );

      console.log(
        `📱 Adherence concern SMS sent to ${patientName} (${adherenceRate.toFixed(
          1
        )}% adherence)`
      );
    } catch (smsError) {
      console.error("❌ Error sending adherence concern SMS:", smsError);
    }
  } catch (error) {
    console.error("Error creating adherence alert:", error);
  }
}

async function scheduleAdherenceCounseling(
  patientRef: DocumentReference,
  tbCode: string
) {
  // Placeholder
}

async function increaseDOTFrequency(
  patientRef: DocumentReference,
  tbCode: string
) {
  // Placeholder
}

async function checkTreatmentCompletion(
  patientRef: DocumentReference,
  tbCode: string
): Promise<boolean> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  try {
    // Get the treatment plan to check overall treatment duration
    const plansQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("status", "==", "Ongoing"),
      limit(1)
    );

    const plansSnapshot = await getDocs(plansQuery);

    if (plansSnapshot.empty) {
      console.log("No active treatment plan found for completion check");
      return false;
    }

    const planDoc = plansSnapshot.docs[0];
    const planData = planDoc.data();

    const startDate = planData.start_date?.toDate();
    const expectedEndDate = planData.end_date?.toDate();

    if (!startDate || !expectedEndDate) {
      console.log("No start or end date found for treatment plan");
      return false;
    }

    // Calculate treatment duration
    const today = new Date();
    const daysInTreatment = Math.floor(
      (today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    // Check if we're at or past the expected end date
    const treatmentCompleted = today >= expectedEndDate;

    // Alternative check: ensure minimum 6 months (180 days) treatment
    const minDaysCompleted = daysInTreatment >= 180;

    console.log(`📊 Treatment completion analysis:`, {
      startDate: startDate.toISOString(),
      expectedEndDate: expectedEndDate.toISOString(),
      today: today.toISOString(),
      daysInTreatment,
      treatmentCompleted,
      minDaysCompleted,
      canComplete: treatmentCompleted || minDaysCompleted,
    });

    return treatmentCompleted || minDaysCompleted;
  } catch (error) {
    console.error("Error checking treatment completion:", error);
    return false;
  }
}

async function completeTreatment(
  patientRef: DocumentReference,
  tbCode: string
): Promise<boolean> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  try {
    console.log(`🎯 Starting treatment completion for TB code ${tbCode}`);

    // 1. Mark treatment plan as completed
    const plansQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("status", "==", "Ongoing"),
      limit(1)
    );

    const plansSnapshot = await getDocs(plansQuery);

    if (!plansSnapshot.empty) {
      const planDoc = plansSnapshot.docs[0];
      await updateDoc(planDoc.ref, {
        status: "Completed",
        completion_date: serverTimestamp(),
        final_outcome: "Cured",
        updated_at: serverTimestamp(),
      });
      console.log(`✅ Treatment plan marked as completed`);
    }

    // 2. Mark continuation phase as completed
    const continuationPhaseQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("phase_name", "==", "Continuation"),
      where("treatment_status", "==", "Ongoing"),
      limit(1)
    );

    const continuationSnapshot = await getDocs(continuationPhaseQuery);

    if (!continuationSnapshot.empty) {
      const phaseDoc = continuationSnapshot.docs[0];
      await updateDoc(phaseDoc.ref, {
        treatment_status: "Completed",
        end_date: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      console.log(`✅ Continuation phase marked as completed`);
    }

    // 3. Update patient status to "Cured"
    const patientDoc = await getDoc(patientRef);
    if (patientDoc.exists()) {
      await updateDoc(patientRef, {
        status: "cured",
        treatment_status: "cured",
        treatment_phase_status: "completed",
        cure_date: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      console.log(`✅ Patient status updated to "cured"`);
    }

    // 4. Cancel any pending medication reminders
    const pendingRemindersQuery = query(
      collection(db, COLLECTIONS.REMINDERS),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("reminder_type", "==", "Medication"),
      where("status", "==", "Pending")
    );

    const pendingRemindersSnapshot = await getDocs(pendingRemindersQuery);
    const batch = writeBatch(db);

    pendingRemindersSnapshot.docs.forEach((reminderDoc) => {
      batch.update(reminderDoc.ref, {
        status: "Cancelled",
        cancellation_reason: "Treatment completed successfully",
        updated_at: serverTimestamp(),
      });
    });

    if (pendingRemindersSnapshot.docs.length > 0) {
      await batch.commit();
      console.log(
        `✅ Cancelled ${pendingRemindersSnapshot.docs.length} pending medication reminders`
      );
    }

    // 5. Create treatment completion notification
    const { notificationService } = await import(
      "../notifications/notification-service"
    );
    await notificationService.createNotification({
      patient_ref: patientRef,
      tb_code: tbCode,
      triggered_by: "system",
      notification_type: "TreatmentCompleted",
      message: `🎉 Treatment completed successfully! Patient ${tbCode} has been cured of tuberculosis.`,
      severity: "low",
      status: "Unread",
    });

    // 6. Send SMS notification about cure
    try {
      // Get patient name for SMS
      const patientDoc = await getDoc(patientRef);
      let patientName = "Patient";

      if (patientDoc.exists()) {
        const patientData = patientDoc.data();
        const userRef = patientData.user_ref as DocumentReference;

        if (userRef) {
          const userDoc = await getDoc(userRef);
          if (userDoc.exists()) {
            const userData = userDoc.data();
            patientName = `${userData.first_name || ""} ${
              userData.last_name || ""
            }`.trim();
          }
        }
      }

      const cureMessage = `Congratulations ${patientName}! 🎉

🏆 TREATMENT COMPLETED SUCCESSFULLY!

Your TB treatment has been completed and you are now CURED! This is a major achievement in your health journey.

✅ FINAL RESULTS:
- Final sputum test: NEGATIVE ✓
- Treatment duration: COMPLETED ✓  
- Patient status: CURED ✓

🎯 WHAT'S NEXT:
- No more daily medication required
- Continue healthy lifestyle practices
- Attend follow-up visits as scheduled
- Watch for any returning symptoms

You've shown incredible dedication and strength throughout this treatment. Congratulations on this amazing milestone!

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;

      await sendPatientSmsNotification(
        patientRef,
        tbCode,
        cureMessage,
        "TreatmentCompleted"
      );

      console.log(`📱 Treatment completion SMS sent to ${patientName}`);
    } catch (smsError) {
      console.error("❌ Error sending treatment completion SMS:", smsError);
      // Don't fail the completion if SMS fails
    }

    console.log(`🎉 Treatment completion process finished successfully!`);

    // 7. Trigger treatment completion modal callback if provided
    try {
      // Check if there's a global treatment completion callback
      if (
        typeof window !== "undefined" &&
        (window as any).onTreatmentCompletion
      ) {
        const patientData = {
          tbCode,
          patientName: "Patient", // Will be filled by completion service
          treatmentStartDate: undefined, // Will be filled by completion service
          treatmentEndDate: new Date(),
          finalSputumResult: "Negative",
          treatmentDuration: undefined, // Will be calculated by completion service
        };

        (window as any).onTreatmentCompletion(patientData);
        console.log(`✅ Treatment completion modal callback triggered`);
      }
    } catch (callbackError) {
      console.error("❌ Error triggering completion modal:", callbackError);
      // Don't fail the completion if modal fails
    }

    return true;
  } catch (error) {
    console.error("Error completing treatment:", error);
    return false;
  }
}

function analyzeAdverseReaction(symptoms: string[]): AdverseReactionAnalysis {
  return {
    severity: "mild",
    causativeMedication: "Unknown",
    recommendedAction: "Monitor",
  }; // Placeholder
}

async function createUrgentNotification(
  patientRef: DocumentReference,
  tbCode: string,
  analysis: AdverseReactionAnalysis
) {
  // Placeholder
}

function generateRecommendation(
  analysis: AdverseReactionAnalysis
): TreatmentRecommendation {
  return {
    requiresDosageAdjustment: false,
  }; // Placeholder
}

async function adjustMedicationPlan(
  patientRef: DocumentReference,
  tbCode: string,
  recommendation: TreatmentRecommendation
) {
  // Placeholder
}

async function scheduleReactionFollowUp(
  patientRef: DocumentReference,
  tbCode: string,
  severity: string
) {
  // Placeholder
}

function categorizeLabResult(labResult: any) {
  return "unknown"; // Placeholder
}

function isNegativeResult(labResult: any) {
  return false; // Placeholder
}

async function updateConversionStatus(
  patientRef: DocumentReference,
  tbCode: string,
  isConverted: boolean
) {
  // Placeholder
}

// function isAbnormalLFT(labResult: any) {
//   return false; // Placeholder
// }

// async function createHepatotoxicityAlert(
//   patientRef: DocumentReference,
//   tbCode: string,
//   labResult: any
// ) {
//   // Placeholder
// }

async function evaluateDosageAdjustment(
  patientRef: DocumentReference,
  tbCode: string,
  labResult: any
) {
  // Placeholder
}

async function addLabEventToTimeline(
  patientRef: DocumentReference,
  tbCode: string,
  labResult: any
) {
  const { COLLECTIONS } = await import("@/lib/constants/collections");
  // Use COLLECTIONS.PATIENT_TIMELINE
  // Placeholder
}

function parseSymptoms(sideEffectsText: string): string[] {
  if (!sideEffectsText) return [];
  return sideEffectsText.split(",").map((symptom) => symptom.trim());
}

async function logTreatmentError(
  error: Error,
  patientRef: DocumentReference,
  tbCode: string,
  message: string
) {
  console.error(`Treatment error: ${message}`, error);

  try {
    // Create notification with proper type
    await notificationService.createNotification({
      patient_ref: patientRef,
      tb_code: tbCode,
      triggered_by: "system",
      notification_type: "SystemUpdate",
      message: `Treatment automation error: ${message}. ${error.message}`,
      status: "Unread",
    });
  } catch (notificationError) {
    console.error("Failed to create error notification:", notificationError);
  }
}

/**
 * Helper function to get patient contact information and send SMS notification
 */
async function sendPatientSmsNotification(
  patientRef: DocumentReference,
  tbCode: string,
  message: string,
  notificationType: string
): Promise<boolean> {
  try {
    // Get patient details
    const patientDoc = await getDoc(patientRef);
    if (!patientDoc.exists()) {
      console.error(`Patient with ID ${patientRef.id} not found`);
      return false;
    }

    const patientData = patientDoc.data();
    const userRef = patientData.user_ref as DocumentReference;

    if (!userRef) {
      console.error(`No user reference found for patient ${patientRef.id}`);
      return false;
    }

    // Get user details for contact information
    const userDoc = await getDoc(userRef);
    if (!userDoc.exists()) {
      console.error(`User with ID ${userRef.id} not found`);
      return false;
    }

    const userData = userDoc.data();
    const contactNumber = userData.contact_number;
    const patientName = `${userData.first_name || ""} ${
      userData.last_name || ""
    }`.trim();

    if (!contactNumber) {
      console.warn(
        `No contact number found for patient ${patientName} (${patientRef.id})`
      );

      // Still create the notification in the database even if SMS can't be sent
      await patientNotificationService.createPatientNotification({
        patient_ref: patientRef,
        tb_code: tbCode,
        notification_type: notificationType,
        notification_msg: message,
        trigger_source: "tb-treatment-automation",
        notification_isRead: false,
      });

      return false;
    }

    // Format phone number for SMS (ensure it starts with + for international format)
    let formattedPhone = contactNumber.trim();
    if (!formattedPhone.startsWith("+")) {
      // Assume Philippines country code if no country code provided
      if (formattedPhone.startsWith("09")) {
        formattedPhone = "+63" + formattedPhone.substring(1);
      } else if (formattedPhone.startsWith("9")) {
        formattedPhone = "+639" + formattedPhone;
      } else {
        formattedPhone = "+63" + formattedPhone;
      }
    }

    console.log(
      `📱 Sending SMS to patient ${patientName} at ${formattedPhone}`
    );

    // Send SMS notification
    try {
      await sendSms({
        recipients: [formattedPhone],
        message: message,
      });

      console.log(`✅ SMS sent successfully to ${patientName}`);

      // Create patient notification record
      await patientNotificationService.createPatientNotification({
        patient_ref: patientRef,
        tb_code: tbCode,
        notification_type: notificationType,
        notification_msg: message,
        trigger_source: "tb-treatment-automation",
        notification_isRead: false,
      });

      return true;
    } catch (smsError) {
      console.error(`❌ Failed to send SMS to ${patientName}:`, smsError);

      // Still create the notification in the database even if SMS failed
      await patientNotificationService.createPatientNotification({
        patient_ref: patientRef,
        tb_code: tbCode,
        notification_type: notificationType,
        notification_msg: `SMS FAILED: ${message}`,
        trigger_source: "tb-treatment-automation",
        notification_isRead: false,
      });

      return false;
    }
  } catch (error) {
    console.error("Error in sendPatientSmsNotification:", error);
    return false;
  }
}

/**
 * SMS message template for phase transition from Intensive to Continuation
 */
function phaseTransitionToContinuationMessage(
  patientName: string,
  tbCode: string
): string {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  return `${greeting} ${patientName},

🎉 GREAT NEWS! Your TB treatment has progressed to the CONTINUATION PHASE!

TB TREATMENT UPDATE
------------------
Patient ID: ${tbCode}
Status: Intensive Phase ✅ COMPLETED
New Phase: Continuation Phase ✅ ACTIVE

WHAT THIS MEANS:
- Your sputum test is NEGATIVE (excellent progress!)
- You've successfully completed 2+ months of intensive treatment
- Your medication regimen will now change to continuation phase

NEXT STEPS:
- Continue taking your medication as prescribed
- Attend all scheduled monthly checkups
- Use TBPillPal app for daily reminders

You're doing great! Keep up the excellent work on your path to complete recovery.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
}

/**
 * SMS message template for Monthly Checkup Summary
 */
function monthlyCheckupSummaryMessage(
  patientName: string,
  tbCode: string,
  checkupData: {
    weight: number;
    side_effects: string;
    lab_results_summary: string;
    symptom_review?: string;
    adherence_check?: string;
  },
  checkupDate: Date
): string {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  const formattedDate = checkupDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  // Determine adherence status
  let adherenceText = "Not specified";
  if (checkupData.adherence_check) {
    adherenceText = checkupData.adherence_check;
  }

  // Format side effects
  let sideEffectsText = "None reported";
  if (checkupData.side_effects && checkupData.side_effects.trim() !== "") {
    sideEffectsText =
      checkupData.side_effects.length > 50
        ? checkupData.side_effects.substring(0, 47) + "..."
        : checkupData.side_effects;
  }

  // Format lab results
  let labResultsText = "No lab tests performed";
  if (
    checkupData.lab_results_summary &&
    checkupData.lab_results_summary.trim() !== ""
  ) {
    labResultsText =
      checkupData.lab_results_summary.length > 60
        ? checkupData.lab_results_summary.substring(0, 57) + "..."
        : checkupData.lab_results_summary;
  }

  // Format symptoms
  let symptomsText = "No symptoms reported";
  if (checkupData.symptom_review && checkupData.symptom_review.trim() !== "") {
    symptomsText =
      checkupData.symptom_review.length > 50
        ? checkupData.symptom_review.substring(0, 47) + "..."
        : checkupData.symptom_review;
  }

  return `${greeting} ${patientName},

📋 MONTHLY CHECKUP SUMMARY
-----------------------
Date: ${formattedDate}
Patient ID: ${tbCode}

RESULTS:
• Weight: ${checkupData.weight}kg
• Symptoms: ${symptomsText}
• Side Effects: ${sideEffectsText}
• Adherence: ${adherenceText}
• Lab Results: ${labResultsText}

STATUS: ✅ Checkup completed successfully

NEXT STEPS:
- Continue taking your medication as prescribed
- Report any new symptoms immediately
- Attend your next scheduled checkup
- Check TBPillPal app for daily reminders

Keep up the great work on your treatment journey!

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
}

/**
 * SMS message template for significant weight changes
 */
function weightChangeNotificationMessage(
  patientName: string,
  tbCode: string,
  previousWeight: number,
  newWeight: number,
  newDosage: string
): string {
  const weightChange = newWeight - previousWeight;
  const isWeightGain = weightChange > 0;
  const weightChangeText = isWeightGain ? "gained" : "lost";
  const weightChangeAbs = Math.abs(weightChange);

  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  return `${greeting} ${patientName},

⚖️ WEIGHT UPDATE & DOSAGE ADJUSTMENT

Your weight has been updated in our system.

WEIGHT CHANGES:
• Previous: ${previousWeight}kg
• Current: ${newWeight}kg
• Change: ${weightChangeText} ${weightChangeAbs}kg

MEDICATION UPDATE:
• New dosage: ${newDosage}
• This change ensures optimal treatment effectiveness

IMPORTANT:
- Your healthcare worker has been notified
- Continue taking medication as newly prescribed
- Maintain a healthy diet and regular exercise
- Report any concerns about weight changes

Patient ID: ${tbCode}

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
}

/**
 * Debug function to check current treatment phase status
 * This helps diagnose phase transition issues
 */
export async function debugPatientPhaseStatus(
  patientRef: DocumentReference,
  tbCode: string
): Promise<{
  currentPhase: string;
  allPhases: any[];
  sputumResult: any;
  phaseDurationMet: boolean;
  treatmentPlanStatus: string;
}> {
  const { COLLECTIONS } = await import("@/lib/constants/collections");

  try {
    console.log(`🔍 DEBUG: Checking phase status for TB code ${tbCode}`);

    // 1. Get current phase
    const currentPhase = await getCurrentPhase(patientRef, tbCode);
    console.log(`📋 Current phase result: ${currentPhase}`);

    // 2. Get ALL treatment phases for this patient
    const allPhasesQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      orderBy("phase_number", "asc")
    );

    const allPhasesSnapshot = await getDocs(allPhasesQuery);
    const allPhases = allPhasesSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
      start_date: doc.data().start_date?.toDate?.() || doc.data().start_date,
      end_date: doc.data().end_date?.toDate?.() || doc.data().end_date,
    }));

    console.log(`📊 ALL PHASES for TB ${tbCode}:`, allPhases);

    // 3. Get latest sputum result
    const sputumResult = await getLatestSputumResult(patientRef, tbCode);
    console.log(`🧪 Latest sputum result:`, sputumResult);

    // 4. Check if phase duration is met (only for intensive phase)
    let phaseDurationMet = false;
    if (currentPhase === "Intensive") {
      phaseDurationMet = await checkPhaseDuration(patientRef, tbCode);
      console.log(`⏰ Phase duration requirement met: ${phaseDurationMet}`);
    }

    // 5. Get treatment plan status
    const treatmentPlanQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      limit(1)
    );

    const treatmentPlanSnapshot = await getDocs(treatmentPlanQuery);
    let treatmentPlanStatus = "Not Found";

    if (!treatmentPlanSnapshot.empty) {
      const planData = treatmentPlanSnapshot.docs[0].data();
      treatmentPlanStatus = planData.status || "Unknown";
      console.log(`📋 Treatment plan status: ${treatmentPlanStatus}`);
    }

    // 6. Summary of findings
    console.log(`🎯 DIAGNOSIS SUMMARY for TB ${tbCode}:`);
    console.log(`   - Current Phase: ${currentPhase}`);
    console.log(`   - Treatment Plan Status: ${treatmentPlanStatus}`);
    console.log(
      `   - Sputum Result: ${
        sputumResult.isNegative ? "NEGATIVE" : "POSITIVE"
      } (${sputumResult.resultValue || "N/A"})`
    );
    console.log(`   - Phase Duration Met: ${phaseDurationMet}`);
    console.log(`   - Total Phases Found: ${allPhases.length}`);

    allPhases.forEach((phase, index) => {
      console.log(
        `   - Phase ${index + 1}: ${phase.phase_name} (${
          phase.treatment_status
        }) - ${phase.start_date?.toISOString?.() || phase.start_date} to ${
          phase.end_date?.toISOString?.() || phase.end_date
        }`
      );
    });

    // 7. Determine what should happen next
    if (currentPhase === "Continuation") {
      console.log(
        `✅ CONCLUSION: Patient is already in continuation phase - no transition needed`
      );
    } else if (currentPhase === "Intensive") {
      if (sputumResult.isNegative && phaseDurationMet) {
        console.log(
          `🚨 CONCLUSION: Patient should transition to continuation phase!`
        );
      } else {
        console.log(
          `⏳ CONCLUSION: Patient not ready for transition - ${
            !sputumResult.isNegative
              ? "sputum not negative"
              : "duration not met"
          }`
        );
      }
    } else {
      console.log(`❓ CONCLUSION: Unusual phase status: ${currentPhase}`);
    }

    return {
      currentPhase,
      allPhases,
      sputumResult,
      phaseDurationMet,
      treatmentPlanStatus,
    };
  } catch (error) {
    console.error(`❌ Error in debug function:`, error);
    throw error;
  }
}
