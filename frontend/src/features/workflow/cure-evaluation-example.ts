// Example usage of the new cure determination functionality in Workflow Orchestrator
import { workflowOrchestrator } from "./workflow-orchestrator";

/**
 * Example: How to evaluate a patient for cure status
 */
export async function exampleCureEvaluation(patientId: string) {
  try {
    console.log("🔍 Starting cure evaluation example...");

    // 1. Evaluate patient for cure using the new method
    const cureEvaluation = await workflowOrchestrator.evaluatePatientForCure(
      patientId
    );

    console.log("Cure Evaluation Result:", {
      outcome: cureEvaluation.outcome,
      canBeDeclaredCured: cureEvaluation.canBeDeclaredCured,
      message: cureEvaluation.message,
      evidence: cureEvaluation.evidence,
      requiredActions: cureEvaluation.requiredActions,
    });

    return cureEvaluation;
  } catch (error) {
    console.error("Error in cure evaluation example:", error);
    throw error;
  }
}

/**
 * Example: How to complete treatment with automatic cure evaluation
 */
export async function exampleTreatmentCompletion(
  patientId: string,
  healthcareWorkerId: string
) {
  try {
    console.log("🎯 Starting treatment completion example...");

    const completionResult =
      await workflowOrchestrator.completeTreatmentWithAutomaticCureEvaluation(
        patientId,
        {
          completionDate: new Date(),
          healthcareWorkerId: healthcareWorkerId,
          notes: "Treatment completed successfully",
          finalLabResults: {
            sputumResult: "negative", // Final sputum test result
            testDate: new Date(),
          },
        }
      );

    console.log("Treatment Completion Result:", {
      success: completionResult.success,
      finalOutcome: completionResult.finalOutcome,
      message: completionResult.message,
      evidence: completionResult.evidence,
    });

    return completionResult;
  } catch (error) {
    console.error("Error in treatment completion example:", error);
    throw error;
  }
}

/**
 * Example: How to track initial bacteriological confirmation for new lab results
 */
export async function exampleTrackInitialConfirmation(patientId: string) {
  try {
    console.log("📝 Tracking initial confirmation example...");

    await workflowOrchestrator.trackInitialBacteriologicalConfirmation(
      patientId,
      {
        testType: "GeneXpert",
        result: "MTB Detected, Rifampicin Resistance Not Detected",
        testDate: new Date(),
      }
    );

    console.log("✅ Initial bacteriological confirmation tracked successfully");
  } catch (error) {
    console.error("Error tracking initial confirmation:", error);
    throw error;
  }
}

/**
 * Example: How to process follow-up lab results during treatment
 */
export async function exampleProcessFollowUpResult(patientId: string) {
  try {
    console.log("📋 Processing follow-up lab result example...");

    await workflowOrchestrator.processFollowUpLabResult(patientId, {
      testType: "Sputum",
      result: "negative", // Follow-up sputum negative
      testDate: new Date(),
    });

    console.log("✅ Follow-up lab result processed successfully");
  } catch (error) {
    console.error("Error processing follow-up result:", error);
    throw error;
  }
}

/**
 * Integration example: Complete workflow from initial diagnosis to cure evaluation
 */
export async function exampleCompleteWorkflow(
  patientId: string,
  healthcareWorkerId: string
) {
  try {
    console.log("🔄 Starting complete workflow example...");

    // Step 1: Track initial confirmation when first positive result comes in
    await exampleTrackInitialConfirmation(patientId);

    // Step 2: During treatment, process follow-up results
    await exampleProcessFollowUpResult(patientId);

    // Step 3: At end of treatment, evaluate for cure and complete treatment
    const cureEvaluation = await exampleCureEvaluation(patientId);

    // Step 4: Complete treatment with automatic cure determination
    const completionResult = await exampleTreatmentCompletion(
      patientId,
      healthcareWorkerId
    );

    console.log("🎉 Complete workflow finished:", {
      initialEvaluation: cureEvaluation.outcome,
      finalCompletion: completionResult.finalOutcome,
      isCured: completionResult.finalOutcome === "cured",
    });

    return {
      cureEvaluation,
      completionResult,
      summary: {
        patientId,
        finalOutcome: completionResult.finalOutcome,
        isCured: completionResult.finalOutcome === "cured",
        message: completionResult.message,
      },
    };
  } catch (error) {
    console.error("Error in complete workflow example:", error);
    throw error;
  }
}

// Usage instructions:
/*
1. For new lab results (initial diagnosis):
   await workflowOrchestrator.trackInitialBacteriologicalConfirmation(patientId, labData);

2. For follow-up lab results during treatment:
   await workflowOrchestrator.processFollowUpLabResult(patientId, labData);

3. For cure evaluation at any time:
   const result = await workflowOrchestrator.evaluatePatientForCure(patientId);

4. For treatment completion with automatic cure determination:
   const result = await workflowOrchestrator.completeTreatmentWithAutomaticCureEvaluation(
     patientId, 
     completionData
   );

These methods work with both existing records (backward compatibility) and new records.
*/
