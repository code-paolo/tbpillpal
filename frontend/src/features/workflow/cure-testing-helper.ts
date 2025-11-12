// Testing helper for cure determination functionality
import { workflowOrchestrator } from "./workflow-orchestrator";
import { db } from "@/lib/firebase";
import {
  collection,
  doc,
  addDoc,
  setDoc,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/constants/collections";

/**
 * Test scenarios for cure determination
 */
export class CureTestingHelper {
  /**
   * Test Scenario 1: Patient eligible for "CURED" status
   */
  static async testCureEligiblePatient(patientId: string) {
    console.log("🧪 Testing CURE ELIGIBLE patient...");

    try {
      // Create mock data for a cure-eligible patient
      await this.setupCureEligiblePatient(patientId);

      // Test the cure evaluation
      const result = await workflowOrchestrator.evaluatePatientForCure(
        patientId
      );

      console.log("✅ CURE ELIGIBLE Test Results:", {
        outcome: result.outcome,
        canBeDeclaredCured: result.canBeDeclaredCured,
        message: result.message,
        evidence: result.evidence,
      });

      return result;
    } catch (error) {
      console.error("❌ Error in cure eligible test:", error);
      throw error;
    }
  }

  /**
   * Test Scenario 2: Patient only eligible for "TREATMENT COMPLETED"
   */
  static async testTreatmentCompletedOnlyPatient(patientId: string) {
    console.log("🧪 Testing TREATMENT COMPLETED ONLY patient...");

    try {
      // Create mock data for treatment completed only
      await this.setupTreatmentCompletedOnlyPatient(patientId);

      // Test the cure evaluation
      const result = await workflowOrchestrator.evaluatePatientForCure(
        patientId
      );

      console.log("✅ TREATMENT COMPLETED Test Results:", {
        outcome: result.outcome,
        canBeDeclaredCured: result.canBeDeclaredCured,
        message: result.message,
        evidence: result.evidence,
      });

      return result;
    } catch (error) {
      console.error("❌ Error in treatment completed test:", error);
      throw error;
    }
  }

  /**
   * Test Scenario 3: Existing patient with limited data (legacy fallback)
   */
  static async testLegacyPatient(patientId: string) {
    console.log("🧪 Testing LEGACY patient (limited data)...");

    try {
      // Create minimal legacy data
      await this.setupLegacyPatient(patientId);

      // Test the cure evaluation (should use fallback)
      const result = await workflowOrchestrator.evaluatePatientForCure(
        patientId
      );

      console.log("✅ LEGACY Test Results:", {
        outcome: result.outcome,
        canBeDeclaredCured: result.canBeDeclaredCured,
        message: result.message,
        evidence: result.evidence,
      });

      return result;
    } catch (error) {
      console.error("❌ Error in legacy test:", error);
      throw error;
    }
  }

  /**
   * Test the complete treatment completion workflow
   */
  static async testCompleteWorkflow(
    patientId: string,
    healthcareWorkerId: string
  ) {
    console.log("🧪 Testing COMPLETE WORKFLOW...");

    try {
      // Setup cure eligible patient
      await this.setupCureEligiblePatient(patientId);

      // Test complete treatment with cure evaluation
      const result =
        await workflowOrchestrator.completeTreatmentWithAutomaticCureEvaluation(
          patientId,
          {
            completionDate: new Date(),
            healthcareWorkerId: healthcareWorkerId,
            notes: "Test treatment completion",
            finalLabResults: {
              sputumResult: "negative",
              testDate: new Date(),
            },
          }
        );

      console.log("✅ COMPLETE WORKFLOW Test Results:", {
        success: result.success,
        finalOutcome: result.finalOutcome,
        message: result.message,
      });

      return result;
    } catch (error) {
      console.error("❌ Error in complete workflow test:", error);
      throw error;
    }
  }

  /**
   * Run all test scenarios
   */
  static async runAllTests() {
    console.log("🚀 Starting ALL CURE DETERMINATION TESTS...");

    const timestamp = Date.now();
    const testPatientIds = [
      `test-cure-eligible-${timestamp}`,
      `test-treatment-completed-${timestamp}`,
      `test-legacy-${timestamp}`,
    ];
    const testHealthcareWorkerId = `test-hcw-${timestamp}`;

    try {
      // Create test healthcare worker
      await this.createTestHealthcareWorker(testHealthcareWorkerId);

      // Test 1: Cure eligible patient
      console.log("\n" + "=".repeat(50));
      const cureTest = await this.testCureEligiblePatient(testPatientIds[0]);

      // Test 2: Treatment completed only
      console.log("\n" + "=".repeat(50));
      const completedTest = await this.testTreatmentCompletedOnlyPatient(
        testPatientIds[1]
      );

      // Test 3: Legacy patient
      console.log("\n" + "=".repeat(50));
      const legacyTest = await this.testLegacyPatient(testPatientIds[2]);

      // Test 4: Complete workflow
      console.log("\n" + "=".repeat(50));
      const workflowTest = await this.testCompleteWorkflow(
        testPatientIds[0],
        testHealthcareWorkerId
      );

      // Summary
      console.log("\n" + "🎯 TEST SUMMARY:");
      console.log("================");
      console.log(`Cure Eligible: ${cureTest.outcome} (should be "cured")`);
      console.log(
        `Treatment Completed: ${completedTest.outcome} (should be "treatment_completed")`
      );
      console.log(
        `Legacy Patient: ${legacyTest.outcome} (fallback evaluation)`
      );
      console.log(
        `Complete Workflow: ${workflowTest.finalOutcome} (should be "cured")`
      );

      return {
        cureTest,
        completedTest,
        legacyTest,
        workflowTest,
        summary: {
          allTestsRan: true,
          cureWorking: cureTest.outcome === "cured",
          treatmentCompletedWorking:
            completedTest.outcome === "treatment_completed",
          legacyFallbackWorking:
            legacyTest.evidence.evaluationMethod === "legacy_fallback",
          workflowWorking: workflowTest.success,
        },
      };
    } catch (error) {
      console.error("❌ Error running all tests:", error);
      throw error;
    }
  }

  /**
   * Setup mock data for cure-eligible patient
   */
  private static async setupCureEligiblePatient(patientId: string) {
    const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 6); // 6 months ago
    const endDate = new Date(); // Today

    // 1. Create patient
    await setDoc(patientRef, {
      first_name: "Test",
      last_name: "CureEligible",
      tb_code: `TB-CURE-${Date.now()}`,
      status: "Active",
      treatment_phase_status: "4R",
      initial_bacteriological_confirmation: {
        test_type: "GeneXpert",
        result: "MTB Detected, Rifampicin Resistance Not Detected",
        confirmation_date: Timestamp.fromDate(startDate),
        is_pulmonary: true,
        source: "test_data",
      },
      created_at: serverTimestamp(),
    });

    // 2. Create treatment plan
    const treatmentPlanRef = await addDoc(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      {
        patient_ref: patientRef,
        tb_code: `TB-CURE-${Date.now()}`,
        status: "Ongoing",
        start_date: Timestamp.fromDate(startDate),
        end_date: Timestamp.fromDate(endDate),
        created_at: serverTimestamp(),
      }
    );

    // 3. Add follow-up sputum results (negative results)
    const month4Date = new Date(startDate);
    month4Date.setMonth(month4Date.getMonth() + 4);

    await addDoc(collection(db, COLLECTIONS.LAB_RESULTS), {
      patient_ref: patientRef,
      test_type: "Sputum",
      result: "negative",
      test_date: Timestamp.fromDate(month4Date),
      month_of_treatment: 4,
      is_follow_up: true,
      created_at: serverTimestamp(),
    });

    // 4. Add recent negative result (last month)
    const month6Date = new Date();
    month6Date.setDate(month6Date.getDate() - 15); // 15 days ago

    await addDoc(collection(db, COLLECTIONS.LAB_RESULTS), {
      patient_ref: patientRef,
      test_type: "Sputum",
      result: "negative",
      test_date: Timestamp.fromDate(month6Date),
      month_of_treatment: 6,
      is_follow_up: true,
      created_at: serverTimestamp(),
    });

    console.log(`📝 Created cure-eligible patient: ${patientId}`);
  }

  /**
   * Setup mock data for treatment completed only patient
   */
  private static async setupTreatmentCompletedOnlyPatient(patientId: string) {
    const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 6);
    const endDate = new Date();

    // 1. Create patient WITHOUT initial confirmation
    await setDoc(patientRef, {
      first_name: "Test",
      last_name: "TreatmentCompleted",
      tb_code: `TB-COMP-${Date.now()}`,
      status: "Active",
      treatment_phase_status: "4R",
      // No initial_bacteriological_confirmation - this makes them ineligible for "cured"
      created_at: serverTimestamp(),
    });

    // 2. Create treatment plan
    await addDoc(collection(db, COLLECTIONS.TREATMENT_PLAN), {
      patient_ref: patientRef,
      tb_code: `TB-COMP-${Date.now()}`,
      status: "Ongoing",
      start_date: Timestamp.fromDate(startDate),
      end_date: Timestamp.fromDate(endDate),
      created_at: serverTimestamp(),
    });

    // 3. Add some follow-up results but not meeting cure criteria
    await addDoc(collection(db, COLLECTIONS.LAB_RESULTS), {
      patient_ref: patientRef,
      test_type: "Sputum",
      result: "negative",
      test_date: Timestamp.fromDate(new Date()),
      month_of_treatment: 6,
      is_follow_up: true,
      created_at: serverTimestamp(),
    });

    console.log(`📝 Created treatment-completed-only patient: ${patientId}`);
  }

  /**
   * Setup minimal legacy patient data
   */
  private static async setupLegacyPatient(patientId: string) {
    const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

    // Create minimal patient data (like existing records)
    await setDoc(patientRef, {
      first_name: "Test",
      last_name: "Legacy",
      tb_code: `TB-LEG-${Date.now()}`,
      status: "Active",
      // Minimal data - no initial_bacteriological_confirmation
      created_at: serverTimestamp(),
    });

    // Add one old lab result
    await addDoc(collection(db, COLLECTIONS.LAB_RESULTS), {
      patient_ref: patientRef,
      test_type: "GeneXpert",
      result: "MTB Detected",
      test_date: Timestamp.fromDate(new Date()),
      created_at: serverTimestamp(),
    });

    console.log(`📝 Created legacy patient: ${patientId}`);
  }

  /**
   * Create test healthcare worker
   */
  private static async createTestHealthcareWorker(healthcareWorkerId: string) {
    const userRef = doc(db, "users", healthcareWorkerId);

    await setDoc(userRef, {
      first_name: "Test",
      last_name: "HealthcareWorker",
      user_type: "healthcare_worker",
      email_address: `test-hcw-${Date.now()}@test.com`,
      created_at: serverTimestamp(),
    });

    console.log(`👨‍⚕️ Created test healthcare worker: ${healthcareWorkerId}`);
  }
}

/**
 * Quick test functions for console usage
 */
export const quickTests = {
  // Test cure evaluation for existing patient
  testExistingPatient: async (patientId: string) => {
    console.log(`🔍 Testing existing patient: ${patientId}`);
    const result = await workflowOrchestrator.evaluatePatientForCure(patientId);
    console.log("Result:", result);
    return result;
  },

  // Run all automated tests
  runAll: () => CureTestingHelper.runAllTests(),

  // Test specific scenario
  testCureEligible: (patientId?: string) =>
    CureTestingHelper.testCureEligiblePatient(
      patientId || `test-cure-${Date.now()}`
    ),

  testTreatmentCompleted: (patientId?: string) =>
    CureTestingHelper.testTreatmentCompletedOnlyPatient(
      patientId || `test-comp-${Date.now()}`
    ),

  testLegacy: (patientId?: string) =>
    CureTestingHelper.testLegacyPatient(
      patientId || `test-legacy-${Date.now()}`
    ),
};

// Export for easy console access
if (typeof window !== "undefined") {
  (window as any).cureTests = quickTests;
  (window as any).workflowOrchestrator = workflowOrchestrator;
}
