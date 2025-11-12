import {
  DocumentReference,
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  orderBy,
  limit,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";

/**
 * Debug why treatment completion is not working for a patient
 */
export async function debugTreatmentCompletion(
  patientRef: DocumentReference,
  tbCode: string
) {
  console.log(`🔍 DEBUGGING TREATMENT COMPLETION for TB ${tbCode}`);
  console.log(`Patient Reference: ${patientRef.id}`);

  try {
    // 1. Check current patient status
    const patientDoc = await getDoc(patientRef);
    if (!patientDoc.exists()) {
      console.log(`❌ Patient document not found`);
      return;
    }

    const patientData = patientDoc.data();
    console.log(`👤 Patient Data:`, {
      status: patientData?.status,
      treatment_status: patientData?.treatment_status,
      treatment_phase_status: patientData?.treatment_phase_status,
      current_regimen: patientData?.current_regimen,
    });

    // 2. Check treatment plan status
    const treatmentPlanQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      orderBy("created_at", "desc"),
      limit(1)
    );

    const treatmentPlanSnapshot = await getDocs(treatmentPlanQuery);
    if (treatmentPlanSnapshot.empty) {
      console.log(`❌ No treatment plan found`);
      return;
    }

    const treatmentPlanData = treatmentPlanSnapshot.docs[0].data();
    console.log(`📋 Treatment Plan:`, {
      id: treatmentPlanSnapshot.docs[0].id,
      status: treatmentPlanData.status,
      start_date: treatmentPlanData.start_date?.toDate()?.toISOString(),
      end_date: treatmentPlanData.end_date?.toDate()?.toISOString(),
      days_since_start: Math.floor(
        (new Date().getTime() -
          treatmentPlanData.start_date?.toDate()?.getTime()) /
          (1000 * 60 * 60 * 24)
      ),
    });

    // 3. Check treatment phases
    const phasesQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      orderBy("phase_number", "asc")
    );

    const phasesSnapshot = await getDocs(phasesQuery);
    console.log(`🔄 Treatment Phases (${phasesSnapshot.docs.length} found):`);

    let currentPhase = "Unknown";
    phasesSnapshot.docs.forEach((phaseDoc, index) => {
      const phaseData = phaseDoc.data();
      console.log(`   Phase ${index + 1}:`, {
        id: phaseDoc.id,
        phase_name: phaseData.phase_name,
        treatment_status: phaseData.treatment_status,
        start_date: phaseData.start_date?.toDate()?.toISOString(),
        end_date: phaseData.end_date?.toDate()?.toISOString(),
        days_since_start: Math.floor(
          (new Date().getTime() - phaseData.start_date?.toDate()?.getTime()) /
            (1000 * 60 * 60 * 24)
        ),
      });

      if (phaseData.treatment_status === "Ongoing") {
        currentPhase = phaseData.phase_name;
      }
    });

    // 4. Check latest sputum results
    const labResultsQuery = query(
      collection(db, COLLECTIONS.LAB_RESULTS),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("test_type", "==", "Sputum"),
      orderBy("test_date", "desc"),
      limit(3)
    );

    const labResultsSnapshot = await getDocs(labResultsQuery);
    console.log(
      `🧪 Latest Sputum Results (${labResultsSnapshot.docs.length} found):`
    );

    let latestResult = null;
    labResultsSnapshot.docs.forEach((labDoc, index) => {
      const labData = labDoc.data();
      console.log(`   Result ${index + 1}:`, {
        id: labDoc.id,
        result: labData.result,
        test_date: labData.test_date?.toDate()?.toISOString(),
        is_negative: isNegativeResult(labData.result),
      });

      if (index === 0) {
        latestResult = labData.result;
      }
    });

    // 5. Check monthly checkups for sputum results
    const checkupsQuery = query(
      collection(db, COLLECTIONS.MONTHLY_CHECKUP),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      orderBy("checkup_date", "desc"),
      limit(3)
    );

    const checkupsSnapshot = await getDocs(checkupsQuery);
    console.log(
      `📅 Latest Monthly Checkups (${checkupsSnapshot.docs.length} found):`
    );

    let latestCheckupSputum = null;
    checkupsSnapshot.docs.forEach((checkupDoc, index) => {
      const checkupData = checkupDoc.data();
      const labResultsSummary = checkupData.lab_results_summary || "";
      const labsRequested = checkupData.labs_requested?.toLowerCase() || "";
      const hasSputum = labsRequested.includes("sputum");

      console.log(`   Checkup ${index + 1}:`, {
        id: checkupDoc.id,
        checkup_date: checkupData.checkup_date?.toDate()?.toISOString(),
        labs_requested: labsRequested,
        lab_results_summary: labResultsSummary,
        has_sputum_request: hasSputum,
        sputum_is_negative: isNegativeResult(labResultsSummary),
      });

      if (index === 0 && hasSputum && labResultsSummary) {
        latestCheckupSputum = labResultsSummary;
      }
    });

    // 6. Check treatment completion conditions
    const today = new Date();
    const startDate = treatmentPlanData.start_date?.toDate();
    const endDate = treatmentPlanData.end_date?.toDate();
    const daysInTreatment = startDate
      ? Math.floor(
          (today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
        )
      : 0;
    const treatmentCompleted = endDate ? today >= endDate : false;
    const minDaysCompleted = daysInTreatment >= 180; // 6 months

    // Get the latest sputum result (lab or checkup)
    let finalSputumResult = latestResult || latestCheckupSputum;
    let isSputumNegative = isNegativeResult(finalSputumResult || "");

    console.log(`\n🎯 TREATMENT COMPLETION ANALYSIS:`);
    console.log(`   Current Phase: ${currentPhase}`);
    console.log(
      `   Latest Sputum Result: "${finalSputumResult}" (Negative: ${isSputumNegative})`
    );
    console.log(`   Days in Treatment: ${daysInTreatment}`);
    console.log(`   Treatment Plan Status: ${treatmentPlanData.status}`);
    console.log(`   Treatment Completed by Date: ${treatmentCompleted}`);
    console.log(`   Minimum Duration Met (180 days): ${minDaysCompleted}`);
    console.log(
      `   Can Complete Treatment: ${
        isSputumNegative && (treatmentCompleted || minDaysCompleted)
      }`
    );

    // 7. Show what needs to happen
    console.log(`\n📝 NEXT STEPS:`);
    if (currentPhase !== "Continuation") {
      console.log(
        `   ❌ Patient not in Continuation phase (currently: ${currentPhase})`
      );
      console.log(`   🔧 Need to transition to Continuation phase first`);
    } else if (!isSputumNegative) {
      console.log(
        `   ❌ Latest sputum result is not negative: "${finalSputumResult}"`
      );
      console.log(`   🔧 Need negative sputum result for treatment completion`);
    } else if (!treatmentCompleted && !minDaysCompleted) {
      console.log(
        `   ❌ Treatment duration not met (${daysInTreatment}/180 days minimum)`
      );
      console.log(`   🔧 Need to wait ${180 - daysInTreatment} more days`);
    } else {
      console.log(`   ✅ All conditions met for treatment completion!`);
      console.log(`   🚀 Should trigger treatment completion automation`);
    }
  } catch (error) {
    console.error(`❌ Error debugging treatment completion:`, error);
  }
}

/**
 * Helper function to check if a result is negative
 */
function isNegativeResult(result: string): boolean {
  if (!result) return false;

  const resultLower = result.toLowerCase();
  const negativeIndicators = [
    "negative",
    "no afb seen",
    "afb not seen",
    "no acid fast bacilli",
    "smear negative",
    "mtb not detected",
    "not detected",
  ];

  return negativeIndicators.some((indicator) =>
    resultLower.includes(indicator)
  );
}

/**
 * Test the treatment completion logic for a specific patient
 */
export async function testTreatmentCompletionForPatient(tbCode: string) {
  try {
    // Find patient by TB code
    const patientsQuery = query(
      collection(db, COLLECTIONS.PATIENTS),
      where("tb_code", "==", tbCode),
      limit(1)
    );

    const patientsSnapshot = await getDocs(patientsQuery);
    if (patientsSnapshot.empty) {
      console.log(`❌ No patient found with TB code: ${tbCode}`);
      return;
    }

    const patientDoc = patientsSnapshot.docs[0];
    const patientRef = patientDoc.ref;

    console.log(
      `🧪 Testing treatment completion for patient: ${patientDoc.id}`
    );

    // Run the debug function
    await debugTreatmentCompletion(patientRef, tbCode);

    // Try to run the actual automation logic
    console.log(`\n🤖 TESTING AUTOMATION LOGIC:`);

    const { evaluatePhaseTransition } = await import(
      "./tb-treatment-automation"
    );
    const result = await evaluatePhaseTransition(patientRef, tbCode);

    console.log(`🎯 Automation Result:`, result);
  } catch (error) {
    console.error(`❌ Error testing treatment completion:`, error);
  }
}
