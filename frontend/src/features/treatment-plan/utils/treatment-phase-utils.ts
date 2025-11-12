import {
  addDoc,
  collection,
  DocumentReference,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { formatISO } from "date-fns";
import { patientTimelineService } from "../../patient-timeline/patient-timeline-service";
import { REGIMEN_MEDICATIONS } from "../../regimen/regimen-data";
import { medicationIntakeService } from "../../medication-intake/medication-intake-service";

/**
 * Interface for dosing information with proper type safety
 */
export interface DosingInfo {
  isAdult: boolean;
  weightBand: string;
  tabletCount: number;
  formulation: string;
  medications: Array<{
    name: string;
    dosage: string;
    tablets_per_dose: number;
  }>;
}

// Local interface for the actual TreatmentPhase structure used in this codebase
interface TreatmentPhase {
  id?: string;
  treatment_plan_ref: DocumentReference;
  patient_ref: DocumentReference;
  tb_code: string;
  phase_name: "intensive" | "Continuation";
  phase_number: number;
  start_date: Timestamp;
  end_date: Timestamp;
  treatment_status: "Ongoing" | "Pending" | "Completed";
  description: string;
  medication_regimen: string;
  tablet_count?: number;
  weight_band?: string;
  requires_sputum_evaluation?: boolean;
  sputum_evaluation_date?: Timestamp;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/**
 * Creates a treatment phase document with consistent logic
 * Can be used for both initial phase creation and phase extensions
 *
 * This is a reusable function that centralizes the logic for creating treatment phases
 * to ensure consistency between initial creation and later extensions.
 */
export async function createTreatmentPhase({
  treatmentPlanRef,
  patientRef,
  tbCode,
  phaseName,
  phaseNumber,
  startDate,
  endDate,
  treatmentStatus,
  regimenName,
  tabletCount,
  weightBand,
  description,
  requiresSputumEvaluation = true,
  notes,
}: {
  treatmentPlanRef: DocumentReference;
  patientRef: DocumentReference;
  tbCode: string;
  phaseName: "intensive" | "Continuation";
  phaseNumber: number;
  startDate: Date;
  endDate: Date;
  treatmentStatus: "Ongoing" | "Pending" | "Completed";
  regimenName: string;
  tabletCount?: number;
  weightBand?: string;
  description?: string;
  requiresSputumEvaluation?: boolean;
  notes?: string;
}): Promise<DocumentReference> {
  console.log(`Creating ${phaseName} phase document (Phase ${phaseNumber})...`);
  // Validate tablet count to prevent undefined values in Firestore
  if (
    tabletCount !== undefined &&
    (typeof tabletCount !== "number" || tabletCount < 0)
  ) {
    throw new Error(
      `Invalid tablet count: ${tabletCount}. Must be a positive number or undefined.`
    );
  }

  // Create base phase data
  const phaseData: Omit<TreatmentPhase, "id"> = {
    treatment_plan_ref: treatmentPlanRef,
    patient_ref: patientRef,
    tb_code: tbCode,
    phase_name: phaseName,
    phase_number: phaseNumber,
    start_date: Timestamp.fromDate(startDate),
    end_date: Timestamp.fromDate(endDate),
    treatment_status: treatmentStatus,
    description: description || `${phaseName} phase (${regimenName})`,
    medication_regimen:
      REGIMEN_MEDICATIONS[regimenName]?.[phaseName]
        ?.map((m) => m.name)
        .join(", ") || "Fixed-dose combination",
    ...(tabletCount !== undefined && { tablet_count: tabletCount }),
    ...(weightBand && { weight_band: weightBand }),
    requires_sputum_evaluation: requiresSputumEvaluation,
    sputum_evaluation_date: Timestamp.fromDate(endDate),
    created_at: serverTimestamp() as Timestamp,
    updated_at: serverTimestamp() as Timestamp,
  };

  // Add optional notes if provided
  if (notes) {
    phaseData.description = `${phaseData.description}. ${notes}`;
  }

  // Create the phase document
  const phaseDocRef = await addDoc(
    collection(db, COLLECTIONS.TREATMENT_PHASES),
    phaseData
  );

  console.log(
    `${phaseName} Phase document ${phaseDocRef.id} created successfully.`
  );

  // Log phase creation to timeline
  try {
    const formattedStartDateStr = formatISO(startDate, {
      representation: "date",
    });
    const formattedEndDateStr = formatISO(endDate, {
      representation: "date",
    });

    await patientTimelineService.addTimelineEntry({
      patient_ref: patientRef,
      tb_code: tbCode,
      info: `Treatment Phase Started: ${phaseName} (Phase ${phaseNumber}). Plan ID: ${treatmentPlanRef.id}. Status: ${treatmentStatus}. Duration: ${formattedStartDateStr} to ${formattedEndDateStr}.`,
    });
  } catch (timelineError) {
    console.error(
      `Failed to log ${phaseName} phase creation to timeline:`,
      timelineError
    );
  }

  return phaseDocRef;
}

/**
 * Generates medication intakes for a treatment phase with consistent logic
 * Can be used for both initial phase creation and phase extensions
 *
 * This is a reusable function that centralizes the logic for generating medication intakes
 * to ensure consistency between initial phase medication creation and extensions.
 * The function properly handles day numbering by accepting a startingDayNumber parameter.
 */
export async function generateMedicationIntakesForPhase({
  patientRef,
  tbCode,
  phaseRef,
  phaseName,
  dosingInfo,
  durationDays,
  startDate,
  startingDayNumber = 0,
}: {
  patientRef: DocumentReference;
  tbCode: string;
  phaseRef: DocumentReference;
  phaseName: "intensive" | "Continuation";
  dosingInfo: DosingInfo;
  durationDays: number;
  startDate: Date;
  startingDayNumber?: number;
}): Promise<
  Array<{ id: string; intake_time: Timestamp; day_number?: number }>
> {
  console.log(
    `Generating medication intakes for ${phaseName} phase (${durationDays} days)...`
  );
  try {
    // Debug logging to identify the issue
    console.log(
      "🔍 DEBUG generateMedicationIntakesForPhase - Full dosingInfo:",
      JSON.stringify(dosingInfo, null, 2)
    );
    console.log(
      "🔍 DEBUG generateMedicationIntakesForPhase - dosingInfo.medications:",
      dosingInfo.medications
    );
    console.log(
      "🔍 DEBUG generateMedicationIntakesForPhase - typeof medications:",
      typeof dosingInfo.medications
    );
    console.log(
      "🔍 DEBUG generateMedicationIntakesForPhase - Array.isArray(medications):",
      Array.isArray(dosingInfo.medications)
    );

    // Input validation: Check if medications is defined and is an array
    if (!dosingInfo.medications || !Array.isArray(dosingInfo.medications)) {
      console.error(
        "❌ ERROR: dosingInfo.medications is undefined or not an array:",
        {
          medications: dosingInfo.medications,
          dosingInfo: dosingInfo,
          phaseName: phaseName,
        }
      );
      throw new Error(
        `Invalid medications data in generateMedicationIntakesForPhase for ${phaseName} phase. Expected array, got: ${typeof dosingInfo.medications}`
      );
    }

    if (dosingInfo.medications.length === 0) {
      console.warn(
        "⚠️ WARNING: dosingInfo.medications is an empty array for",
        phaseName,
        "phase"
      );
      return [];
    }

    // Map medications from dosing info with consistent structure
    const medicationsToCreate = (dosingInfo.medications || [])
      .map((med: any) => {
        // Validate required medication fields
        if (!med || typeof med !== "object") {
          console.error("Invalid medication entry:", med);
          return null;
        }

        // Ensure required fields exist with defaults
        return {
          name: med.name || "Unknown Medication",
          dosage: med.dosage || "0mg",
          tablets_per_dose: Number(med.tablets_per_dose) || 0,
          formulation: dosingInfo?.formulation || "Unknown",
          weight_band: dosingInfo?.weightBand || "Unknown",
          is_adult_dosing: Boolean(dosingInfo?.isAdult),
        };
      })
      .filter(Boolean); // Remove any null entries from invalid medications

    console.log(
      `Creating medications with standardized dosing for ${phaseName} phase:`,
      {
        weightBand: dosingInfo.weightBand,
        totalTabletCount: dosingInfo.tabletCount,
        isAdult: dosingInfo.isAdult,
        duration: durationDays,
        medications: medicationsToCreate,
        startingDayNumber:
          startingDayNumber > 0 ? startingDayNumber + 1 : undefined,
      }
    );

    // Create the medication intakes using the medication intake service
    const createdIntakes =
      await medicationIntakeService.createInitialMedicationIntakes(
        patientRef,
        tbCode,
        phaseRef,
        phaseName,
        medicationsToCreate,
        dosingInfo.tabletCount,
        durationDays,
        startDate,
        startingDayNumber
      );

    console.log(
      `Successfully created ${createdIntakes.length} medication intakes for ${phaseName} phase.`
    );

    return createdIntakes;
  } catch (error) {
    console.error(
      `Error generating medication intakes for ${phaseName} phase:`,
      error
    );
    throw error;
  }
}
