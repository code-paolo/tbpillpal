import { createAssessmentPrompt } from "../utils/assessment-prompt";
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  getDoc,
  Timestamp,
  doc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { treatmentPlanService } from "../../treatment-plan/treatment-plan-service";

const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY;
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

// Define the progress status type
type ProgressStatus =
  | "Stable"
  | "Getting Better"
  | "Improving"
  | "Nothing Changed"
  | "Worse"
  | "Declining";

interface AssessmentData {
  patientName: string;
  treatmentStartDate: string;
  summaryData: {
    symptomChanges: string;
    healthTrends: string;
    overallAssessment: string;
  };
  timelineEvents: Array<{
    date: string;
    time?: string;
    type: string;
    description: string;
    status: ProgressStatus;
    flag?: string;
  }>;
  latestWeight: number;
  checkupsCompleted: number;
  adherenceRate: number;
  sputumConverted: boolean;
  phaseTransitionReady: boolean;
  nonAdherenceRiskLevel: "Low" | "Medium" | "High";
  nonAdherenceRiskScore: number;
  nonAdherenceRiskFactors: string[];
}

// Define interfaces for Firestore data
interface WeightEntry {
  id: string;
  weight: number;
  created_at: any;
  timestamp?: Date;
  [key: string]: any;
}

interface TreatmentPhase {
  id: string;
  phase_name: string;
  phase_number: number;
  start_date: any;
  end_date: any;
  treatment_status: string;
  medication_regimen?: string;
  [key: string]: any;
}

interface MonthlyCheckup {
  id: string;
  weight?: number;
  symptom_review?: string;
  side_effects?: string;
  checkup_date: any;
  date?: Date;
  [key: string]: any;
}

interface LabResult {
  id: string;
  test_type: string;
  result: string;
  test_date: any;
  date?: Date;
  [key: string]: any;
}

// Add these interfaces to support new data types
interface AdherenceData {
  id: string;
  adherence_rate: number;
  missed_doses: number;
  total_doses: number;
  phase_type: string;
  [key: string]: any;
}

interface AdverseReactionData {
  id: string;
  medication_name: string;
  reaction_description: string;
  severity: string;
  reported_at: any;
  date?: Date;
  [key: string]: any;
}

interface SputumResult {
  id: string;
  test_type: string;
  result: string;
  test_date: any;
  date?: Date;
  is_conversion?: boolean;
  [key: string]: any;
}

/**
 * Fetch patient weight history from the patient_weights collection
 */
export async function fetchPatientWeightHistory(
  patientId: string,
  tbCode: string
): Promise<WeightEntry[]> {
  try {
    const weightCollection = collection(db, COLLECTIONS.PATIENT_WEIGHTS);
    const weightQuery = query(
      weightCollection,
      where("tb_code", "==", tbCode),
      orderBy("created_at", "desc"),
      limit(10)
    );

    const weightSnapshot = await getDocs(weightQuery);
    return weightSnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        weight: data.weight || 0,
        timestamp: data.created_at?.toDate() || new Date(),
      } as WeightEntry;
    });
  } catch (error) {
    console.error("Error fetching patient weight history:", error);
    return [];
  }
}

/**
 * Fetch treatment plan details from treatment_plan collection
 */
export async function fetchTreatmentPlanDetails(patientId: string) {
  try {
    const treatmentPlan = await treatmentPlanService.getActiveTreatmentPlan(
      patientId
    );

    if (!treatmentPlan) {
      return null;
    }

    // Get treatment phases
    const phasesCollection = collection(db, COLLECTIONS.TREATMENT_PHASES);
    const phasesQuery = query(
      phasesCollection,
      where("treatment_plan_ref", "==", treatmentPlan.id),
      orderBy("phase_number", "asc")
    );

    const phasesSnapshot = await getDocs(phasesQuery);
    const phases = phasesSnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        phase_name: data.phase_name || "Unknown",
        phase_number: data.phase_number || 0,
        treatment_status: data.treatment_status || "Unknown",
      } as TreatmentPhase;
    });

    // Get regimen details
    let regimenData = null;
    if (treatmentPlan.regimen_ref) {
      const regimenDoc = await getDoc(treatmentPlan.regimen_ref);
      if (regimenDoc.exists()) {
        regimenData = regimenDoc.data();
      }
    }

    return {
      ...treatmentPlan,
      phases,
      regimen: regimenData,
    };
  } catch (error) {
    console.error("Error fetching treatment plan details:", error);
    return null;
  }
}

/**
 * Fetch monthly checkups
 */
export async function fetchMonthlyCheckups(
  patientId: string,
  tbCode: string
): Promise<MonthlyCheckup[]> {
  try {
    const checkupsCollection = collection(db, COLLECTIONS.MONTHLY_CHECKUP);
    const checkupsQuery = query(
      checkupsCollection,
      where("tb_code", "==", tbCode),
      orderBy("checkup_date", "desc")
    );

    const checkupsSnapshot = await getDocs(checkupsQuery);
    return checkupsSnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        weight: data.weight || 0,
        symptom_review: data.symptom_review || "",
        side_effects: data.side_effects || "",
        date: data.checkup_date?.toDate() || new Date(),
      } as MonthlyCheckup;
    });
  } catch (error) {
    console.error("Error fetching monthly checkups:", error);
    return [];
  }
}

/**
 * Fetch lab results
 */
export async function fetchLabResults(
  patientId: string,
  tbCode: string
): Promise<LabResult[]> {
  try {
    const labsCollection = collection(db, COLLECTIONS.LAB_RESULTS);
    const labsQuery = query(
      labsCollection,
      where("tb_code", "==", tbCode),
      orderBy("test_date", "desc")
    );

    const labsSnapshot = await getDocs(labsQuery);
    return labsSnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        test_type: data.test_type || "Unknown",
        result: data.result || "",
        date: data.test_date?.toDate() || new Date(),
      } as LabResult;
    });
  } catch (error) {
    console.error("Error fetching lab results:", error);
    return [];
  }
}

/**
 * Calculate medication adherence rate from medication intakes
 */
export async function calculateMedicationAdherence(
  patientId: string,
  tbCode: string
): Promise<AdherenceData> {
  try {
    const medicationIntakesCollection = collection(
      db,
      COLLECTIONS.MEDICATION_INTAKES
    );
    const intakesQuery = query(
      medicationIntakesCollection,
      where("tb_code", "==", tbCode),
      orderBy("intake_time", "desc")
    );

    const intakesSnapshot = await getDocs(intakesQuery);
    const intakes = intakesSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    // Count total and completed doses
    const totalDoses = intakes.length;
    const completedDoses = intakes.filter(
      (intake) => intake.adherence_status === "Completed"
    ).length;
    const missedDoses = intakes.filter(
      (intake) => intake.adherence_status === "Missed"
    ).length;

    // Calculate separate adherence rates for intensive and continuation phases
    const intensivePhaseIntakes = intakes.filter(
      (intake) =>
        intake.treatment_phase_ref &&
        (intake.phase_type === "Intensive" || intake.phase_name === "Intensive")
    );

    const continuationPhaseIntakes = intakes.filter(
      (intake) =>
        intake.treatment_phase_ref &&
        (intake.phase_type === "Continuation" ||
          intake.phase_name === "Continuation")
    );

    const intensiveAdherence =
      intensivePhaseIntakes.length > 0
        ? intensivePhaseIntakes.filter(
            (i) => i.adherence_status === "Completed"
          ).length / intensivePhaseIntakes.length
        : 0;

    const continuationAdherence =
      continuationPhaseIntakes.length > 0
        ? continuationPhaseIntakes.filter(
            (i) => i.adherence_status === "Completed"
          ).length / continuationPhaseIntakes.length
        : 0;

    // Determine which phase is current
    const currentPhaseType =
      intensivePhaseIntakes.length > 0 &&
      intensivePhaseIntakes[0].intake_time?.toDate() >
        new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
        ? "Intensive"
        : "Continuation";

    const adherenceRate = totalDoses > 0 ? completedDoses / totalDoses : 0;

    return {
      id: "adherence-summary",
      adherence_rate: adherenceRate,
      missed_doses: missedDoses,
      total_doses: totalDoses,
      intensive_phase_adherence: intensiveAdherence,
      continuation_phase_adherence: continuationAdherence,
      phase_type: currentPhaseType,
    };
  } catch (error) {
    console.error("Error calculating medication adherence:", error);
    return {
      id: "adherence-summary",
      adherence_rate: 0,
      missed_doses: 0,
      total_doses: 0,
      phase_type: "Unknown",
    };
  }
}

/**
 * Fetch adverse reactions
 */
export async function fetchAdverseReactions(
  patientId: string,
  tbCode: string
): Promise<AdverseReactionData[]> {
  try {
    const reactionsCollection = collection(db, COLLECTIONS.ADVERSE_REACTION);
    const reactionsQuery = query(
      reactionsCollection,
      where("tb_code", "==", tbCode),
      orderBy("reported_at", "desc")
    );

    const reactionsSnapshot = await getDocs(reactionsQuery);
    return reactionsSnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        medication_name: data.medication_name || "Unknown medication",
        reaction_description: data.reaction_description || "",
        severity: data.severity || "Unknown",
        date: data.reported_at?.toDate() || new Date(),
      } as AdverseReactionData;
    });
  } catch (error) {
    console.error("Error fetching adverse reactions:", error);
    return [];
  }
}

/**
 * Check for sputum conversion (a key TB treatment success indicator)
 */
export async function trackSputumConversion(
  patientId: string,
  tbCode: string
): Promise<{
  hasConversion: boolean;
  conversionDate?: Date;
  sputumResults: SputumResult[];
}> {
  try {
    const labResultsCollection = collection(db, COLLECTIONS.LAB_RESULTS);
    const sputumQuery = query(
      labResultsCollection,
      where("tb_code", "==", tbCode),
      where("test_type", "in", ["Sputum", "GeneXpert", "Smear Microscopy"]),
      orderBy("test_date", "asc")
    );

    const sputumSnapshot = await getDocs(sputumQuery);
    const sputumResults = sputumSnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        test_type: data.test_type || "Unknown",
        result: data.result || "",
        date: data.test_date?.toDate() || new Date(),
      } as SputumResult;
    });

    // Check for conversion from positive to negative
    let hasConversion = false;
    let conversionDate = undefined;

    if (sputumResults.length >= 2) {
      // Find the first positive result
      const firstPositiveIndex = sputumResults.findIndex(
        (result) =>
          result.result &&
          (result.result.toLowerCase().includes("positive") ||
            result.result.toLowerCase().includes("detected"))
      );

      if (firstPositiveIndex >= 0) {
        // Find the first negative result after the first positive
        for (let i = firstPositiveIndex + 1; i < sputumResults.length; i++) {
          const result = sputumResults[i];
          if (
            result.result &&
            (result.result.toLowerCase().includes("negative") ||
              result.result.toLowerCase().includes("not detected"))
          ) {
            hasConversion = true;
            conversionDate = result.date;

            // Mark this result as the conversion point
            sputumResults[i] = {
              ...sputumResults[i],
              is_conversion: true,
            };

            break;
          }
        }
      }
    }

    return {
      hasConversion,
      conversionDate,
      sputumResults,
    };
  } catch (error) {
    console.error("Error tracking sputum conversion:", error);
    return {
      hasConversion: false,
      sputumResults: [],
    };
  }
}

/**
 * Check for phase transitions and readiness for next phase
 */
export async function analyzePhaseTransition(
  patientId: string,
  treatmentPlanId: string
): Promise<{
  isReadyForTransition: boolean;
  currentPhase: string;
  nextPhase: string;
  transitionRequirements: string[];
  missingRequirements: string[];
}> {
  try {
    // Get treatment phases
    const phasesCollection = collection(db, COLLECTIONS.TREATMENT_PHASES);
    const phasesQuery = query(
      phasesCollection,
      where("treatment_plan_ref", "==", treatmentPlanId),
      orderBy("phase_number", "asc")
    );

    const phasesSnapshot = await getDocs(phasesQuery);
    const phases = phasesSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    if (phases.length === 0) {
      return {
        isReadyForTransition: false,
        currentPhase: "Unknown",
        nextPhase: "Unknown",
        transitionRequirements: [],
        missingRequirements: ["No treatment phases found"],
      };
    }

    // Find current active phase
    const currentPhaseIndex = phases.findIndex(
      (phase) => phase.treatment_status === "Ongoing"
    );

    if (currentPhaseIndex === -1) {
      // No active phase found
      return {
        isReadyForTransition: false,
        currentPhase: "None",
        nextPhase: "None",
        transitionRequirements: [],
        missingRequirements: ["No active treatment phase found"],
      };
    }

    const currentPhase = phases[currentPhaseIndex];
    const isLastPhase = currentPhaseIndex === phases.length - 1;

    if (isLastPhase) {
      // No next phase to transition to
      return {
        isReadyForTransition: false,
        currentPhase: currentPhase.phase_name,
        nextPhase: "Treatment Completion",
        transitionRequirements: ["Final sputum test", "Final checkup"],
        missingRequirements: [],
      };
    }

    const nextPhase = phases[currentPhaseIndex + 1];

    // Define requirements based on current phase
    const transitionRequirements =
      currentPhase.phase_name === "Intensive"
        ? [
            "Sputum conversion test",
            "Completed intensive phase duration",
            "Monthly checkup",
          ]
        : ["Final sputum test", "Final checkup"];

    // Check if requirements are met
    const missingRequirements = [];

    // 1. Check if current phase end date is approaching (within 7 days)
    const currentPhaseEndDate = currentPhase.end_date?.toDate();
    const isApproachingEndDate =
      currentPhaseEndDate &&
      currentPhaseEndDate.getTime() - Date.now() <= 7 * 24 * 60 * 60 * 1000;

    if (!isApproachingEndDate) {
      missingRequirements.push("Current phase duration not yet completed");
    }

    // 2. Check for required sputum test
    if (currentPhase.phase_name === "Intensive") {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const tbCode = phases[0].tb_code;

      const labResultsCollection = collection(db, COLLECTIONS.LAB_RESULTS);
      const recentSputumQuery = query(
        labResultsCollection,
        where("tb_code", "==", tbCode),
        where("test_type", "in", ["Sputum", "GeneXpert", "Smear Microscopy"]),
        where(
          "test_date",
          ">=",
          Timestamp.fromDate(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))
        ),
        orderBy("test_date", "desc"),
        limit(1)
      );

      const sputumSnapshot = await getDocs(recentSputumQuery);
      if (sputumSnapshot.empty) {
        missingRequirements.push("Recent sputum test not found");
      }
    }

    // 3. Check for recent monthly checkup
    const checkupsCollection = collection(db, COLLECTIONS.MONTHLY_CHECKUP);
    const recentCheckupQuery = query(
      checkupsCollection,
      where("patient_ref", "==", doc(db, COLLECTIONS.PATIENTS, patientId)),
      where(
        "checkup_date",
        ">=",
        Timestamp.fromDate(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))
      ),
      orderBy("checkup_date", "desc"),
      limit(1)
    );

    const checkupSnapshot = await getDocs(recentCheckupQuery);
    if (checkupSnapshot.empty) {
      missingRequirements.push("Recent monthly checkup not found");
    }

    const isReadyForTransition = missingRequirements.length === 0;

    return {
      isReadyForTransition,
      currentPhase: currentPhase.phase_name,
      nextPhase: nextPhase.phase_name,
      transitionRequirements,
      missingRequirements,
    };
  } catch (error) {
    console.error("Error analyzing phase transition:", error);
    return {
      isReadyForTransition: false,
      currentPhase: "Unknown",
      nextPhase: "Unknown",
      transitionRequirements: [],
      missingRequirements: ["Error analyzing phase transition"],
    };
  }
}

/**
 * Calculate non-adherence risk score based on missed doses, side effects, and missed appointments
 */
export async function calculateNonAdherenceRiskScore(
  patientId: string,
  tbCode: string
): Promise<{
  riskScore: number;
  riskLevel: "Low" | "Medium" | "High";
  riskFactors: string[];
}> {
  try {
    let riskScore = 0;
    const riskFactors = [];

    // Factor 1: Missed doses (up to 5 points)
    const adherenceData = await calculateMedicationAdherence(patientId, tbCode);
    if (adherenceData.adherence_rate < 0.7) {
      riskScore += 5;
      riskFactors.push(
        `Low adherence rate (${(adherenceData.adherence_rate * 100).toFixed(
          1
        )}%)`
      );
    } else if (adherenceData.adherence_rate < 0.85) {
      riskScore += 3;
      riskFactors.push(
        `Moderate adherence rate (${(
          adherenceData.adherence_rate * 100
        ).toFixed(1)}%)`
      );
    } else if (adherenceData.adherence_rate < 0.95) {
      riskScore += 1;
      riskFactors.push(
        `Slightly suboptimal adherence (${(
          adherenceData.adherence_rate * 100
        ).toFixed(1)}%)`
      );
    }

    // Factor 2: Adverse reactions (up to 5 points)
    const reactions = await fetchAdverseReactions(patientId, tbCode);

    const severityPoints = {
      Severe: 5,
      Moderate: 3,
      Mild: 1,
    };

    // Only count recent reactions (last 30 days)
    const recentReactions = reactions.filter(
      (r) => r.date && r.date > new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    );

    if (recentReactions.length > 0) {
      // Find most severe recent reaction
      const maxSeverity = recentReactions.reduce((max, reaction) => {
        const severityPoint = severityPoints[reaction.severity] || 0;
        return Math.max(max, severityPoint);
      }, 0);

      riskScore += maxSeverity;

      if (maxSeverity >= 3) {
        riskFactors.push(
          `Recent ${maxSeverity === 5 ? "severe" : "moderate"} adverse reaction`
        );
      }
    }

    // Factor 3: Missed appointments (up to 5 points)
    const checkupsCollection = collection(db, COLLECTIONS.MONTHLY_CHECKUP);
    const checkupsQuery = query(
      checkupsCollection,
      where("patient_ref", "==", doc(db, COLLECTIONS.PATIENTS, patientId)),
      orderBy("checkup_date", "desc"),
      limit(5)
    );

    const checkupSnapshot = await getDocs(checkupsQuery);
    const checkups = checkupSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    // Check for gaps in monthly checkups
    if (checkups.length > 0) {
      const latestCheckupDate = checkups[0].checkup_date?.toDate();

      if (latestCheckupDate) {
        const daysSinceLastCheckup = Math.floor(
          (Date.now() - latestCheckupDate.getTime()) / (24 * 60 * 60 * 1000)
        );

        if (daysSinceLastCheckup > 60) {
          riskScore += 5;
          riskFactors.push(
            `Missed multiple checkups (${daysSinceLastCheckup} days since last checkup)`
          );
        } else if (daysSinceLastCheckup > 45) {
          riskScore += 3;
          riskFactors.push(
            `Delayed checkup (${daysSinceLastCheckup} days since last checkup)`
          );
        } else if (daysSinceLastCheckup > 35) {
          riskScore += 1;
          riskFactors.push(
            `Slightly overdue for checkup (${daysSinceLastCheckup} days since last checkup)`
          );
        }
      }
    } else {
      riskScore += 5;
      riskFactors.push("No checkup records found");
    }

    // Factor 4: Weight loss during treatment (up to 5 points)
    const weightHistory = await fetchPatientWeightHistory(patientId, tbCode);

    if (weightHistory.length >= 2) {
      const initialWeight = weightHistory[weightHistory.length - 1].weight;
      const latestWeight = weightHistory[0].weight;
      const weightChange = latestWeight - initialWeight;

      if (weightChange < -2) {
        riskScore += 5;
        riskFactors.push(
          `Significant weight loss (${Math.abs(weightChange).toFixed(1)} kg)`
        );
      } else if (weightChange < 0) {
        riskScore += 2;
        riskFactors.push(
          `Minor weight loss (${Math.abs(weightChange).toFixed(1)} kg)`
        );
      }
    }

    // Determine risk level
    let riskLevel: "Low" | "Medium" | "High" = "Low";
    if (riskScore >= 10) {
      riskLevel = "High";
    } else if (riskScore >= 5) {
      riskLevel = "Medium";
    }

    return {
      riskScore,
      riskLevel,
      riskFactors,
    };
  } catch (error) {
    console.error("Error calculating non-adherence risk score:", error);
    return {
      riskScore: 0,
      riskLevel: "Low",
      riskFactors: ["Error calculating risk score"],
    };
  }
}

export async function generatePatientAssessment(patientData: {
  id: string;
  name: string;
  screeningData?: any;
  treatmentData?: any;
  medicationData?: any;
  checkupData?: any;
  labResults?: any;
  tbCode: string;
}): Promise<AssessmentData> {
  try {
    // Enrich the data with weight history and treatment details
    const weightHistory = await fetchPatientWeightHistory(
      patientData.id,
      patientData.tbCode
    );
    const treatmentPlanDetails = await fetchTreatmentPlanDetails(
      patientData.id
    );
    const monthlyCheckups = await fetchMonthlyCheckups(
      patientData.id,
      patientData.tbCode
    );
    const labResults = await fetchLabResults(
      patientData.id,
      patientData.tbCode
    );

    // Add new enhanced data points
    const adherenceData = await calculateMedicationAdherence(
      patientData.id,
      patientData.tbCode
    );
    const adverseReactions = await fetchAdverseReactions(
      patientData.id,
      patientData.tbCode
    );
    const sputumConversionData = await trackSputumConversion(
      patientData.id,
      patientData.tbCode
    );

    // Only get phase transition data if we have a treatment plan
    const phaseTransitionData = treatmentPlanDetails?.id
      ? await analyzePhaseTransition(patientData.id, treatmentPlanDetails.id)
      : null;

    // Calculate non-adherence risk
    const nonAdherenceRisk = await calculateNonAdherenceRiskScore(
      patientData.id,
      patientData.tbCode
    );

    // Map the data to the expected format for the prompt
    const promptData = {
      name: patientData.name,
      tbCode: patientData.tbCode,
      weightHistory: weightHistory.map((entry) => ({
        weight: entry.weight,
        timestamp: entry.timestamp,
      })),
      treatmentPlan: treatmentPlanDetails
        ? {
            start_date: treatmentPlanDetails.start_date,
            end_date: treatmentPlanDetails.end_date,
            status: treatmentPlanDetails.status,
            regimen: treatmentPlanDetails.regimen,
          }
        : undefined,
      treatmentPhases: treatmentPlanDetails?.phases?.map((phase) => ({
        phase_name: phase.phase_name,
        phase_number: phase.phase_number,
        start_date: phase.start_date,
        end_date: phase.end_date,
        treatment_status: phase.treatment_status,
        medication_regimen: phase.medication_regimen,
      })),
      isIntensivePhase: treatmentPlanDetails?.phases?.some((phase) => {
        const typedPhase = phase as any;
        return (
          typedPhase.phase_name === "Intensive" &&
          typedPhase.treatment_status === "Ongoing"
        );
      }),
      monthlyCheckups: monthlyCheckups.map((checkup) => ({
        id: checkup.id,
        weight: checkup.weight,
        symptom_review: checkup.symptom_review,
        side_effects: checkup.side_effects,
        checkup_date: checkup.checkup_date,
        date: checkup.date,
      })),
      labResults: labResults.map((lab) => ({
        test_type: lab.test_type,
        result: lab.result,
        test_date: lab.test_date,
        date: lab.date,
      })),
      // New enhanced data points
      adherence: {
        rate: adherenceData.adherence_rate,
        missedDoses: adherenceData.missed_doses,
        totalDoses: adherenceData.total_doses,
      },
      adverseReactions: adverseReactions.map((reaction) => ({
        medicationName: reaction.medication_name,
        description: reaction.reaction_description,
        severity: reaction.severity,
        date: reaction.date,
      })),
      sputumConversion: {
        hasConversion: sputumConversionData.hasConversion,
        conversionDate: sputumConversionData.conversionDate,
        results: sputumConversionData.sputumResults.map((r) => ({
          type: r.test_type,
          result: r.result,
          date: r.date,
          isConversion: r.is_conversion,
        })),
      },
      phaseTransition: phaseTransitionData
        ? {
            isReadyForTransition: phaseTransitionData.isReadyForTransition,
            currentPhase: phaseTransitionData.currentPhase,
            nextPhase: phaseTransitionData.nextPhase,
            missingRequirements: phaseTransitionData.missingRequirements,
          }
        : null,
      nonAdherenceRisk: {
        score: nonAdherenceRisk.riskScore,
        level: nonAdherenceRisk.riskLevel,
        factors: nonAdherenceRisk.riskFactors,
      },
      screeningData: patientData.screeningData,
      treatmentData: patientData.treatmentData,
      medicationData: patientData.medicationData,
      checkupData: patientData.checkupData,
    };

    // Create the prompt with detailed data
    const prompt = createAssessmentPrompt(promptData);

    // Call Groq API
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: "llama3-70b-8192",
        messages: [
          {
            role: "system",
            content:
              "You are a TB treatment specialist providing concise health assessments based on patient data. Focus on TB treatment progress indicators like weight changes, symptom improvements, sputum conversion, and treatment adherence. Highlight any concerning trends requiring intervention. Format all responses as clean JSON without markdown.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.2,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const data = await response.json();
    const result = JSON.parse(data.choices[0].message.content);

    // Extract treatment start date from the treatment plan
    const treatmentStartDate = treatmentPlanDetails?.start_date
      ? new Date(
          treatmentPlanDetails.start_date.seconds * 1000
        ).toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : result.timelineEvents.find((event: any) => event.type === "Treatment")
          ?.date || "Unknown";

    // Get latest weight from weight history
    const latestWeight =
      weightHistory.length > 0
        ? weightHistory[0].weight
        : monthlyCheckups.length > 0 && monthlyCheckups[0].weight
        ? monthlyCheckups[0].weight
        : 0;

    // Count completed checkups
    const checkupsCompleted = monthlyCheckups.length;

    // Process the response
    return {
      patientName: patientData.name,
      treatmentStartDate,
      summaryData: result.summaryData,
      timelineEvents: result.timelineEvents,
      latestWeight,
      checkupsCompleted,
      // Add enhanced data
      adherenceRate: adherenceData.adherence_rate,
      sputumConverted: sputumConversionData.hasConversion,
      phaseTransitionReady: phaseTransitionData?.isReadyForTransition || false,
      nonAdherenceRiskLevel: nonAdherenceRisk.riskLevel,
      nonAdherenceRiskScore: nonAdherenceRisk.riskScore,
      nonAdherenceRiskFactors: nonAdherenceRisk.riskFactors,
    };
  } catch (error) {
    console.error("Error generating assessment:", error);
    return {
      patientName: patientData.name,
      treatmentStartDate: "Unknown",
      summaryData: {
        symptomChanges: "Unable to analyze symptom changes due to an error.",
        healthTrends: "Unable to analyze health trends due to an error.",
        overallAssessment:
          "Assessment generation failed. Please try again later.",
      },
      timelineEvents: [],
      latestWeight: 0,
      checkupsCompleted: 0,
      adherenceRate: 0,
      sputumConverted: false,
      phaseTransitionReady: false,
      nonAdherenceRiskLevel: "Unknown",
      nonAdherenceRiskScore: 0,
      nonAdherenceRiskFactors: ["Error generating assessment"],
    };
  }
}
