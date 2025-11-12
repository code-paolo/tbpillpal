import { rankService } from "./rank-service";

/**
 * Experience point values for different actions
 */
export const EXPERIENCE_VALUES = {
  // Medication intake experience points
  MEDICATION_INTAKE_TAKEN: 5,
  MEDICATION_INTAKE_STREAK_3_DAYS: 15,
  MEDICATION_INTAKE_STREAK_7_DAYS: 50,
  MEDICATION_INTAKE_STREAK_30_DAYS: 200,

  // Checkup experience points
  ATTEND_MONTHLY_CHECKUP: 100,

  // Treatment phase experience points
  COMPLETE_INTENSIVE_PHASE: 500,
  COMPLETE_CONTINUATION_PHASE: 1000,

  // Treatment completion
  COMPLETE_TREATMENT: 2000,

  // Lab result conversion (negative)
  LAB_CONVERSION: 300,

  // Weight gain
  WEIGHT_GAIN: 50, // per kg gained
};

/**
 * Functions to be triggered when certain events occur that affect rank
 */
export const rankTriggers = {
  /**
   * Triggered when a patient gains weight
   * @param patientId ID of the patient
   * @param weightGain Amount of weight gained
   */
  async onWeightGain(patientId: string, weightGain: number) {
    try {
      // Award experience based on weight gain (1kg = 10 experience points)
      const experienceToAdd = Math.round(weightGain * 10);

      if (experienceToAdd > 0) {
        await rankService.addPatientExperience(patientId, experienceToAdd);
        console.log(
          `Added ${experienceToAdd} experience for weight gain of ${weightGain}kg`
        );
      }
    } catch (error) {
      console.error("Error in weight gain rank trigger:", error);
    }
  },

  /**
   * Triggered when a patient's lab results convert from positive to negative
   * @param patientId ID of the patient
   */
  async onLabConversion(patientId: string) {
    try {
      // Award significant experience for lab conversion (milestone achievement)
      const experienceToAdd = 50;

      await rankService.addPatientExperience(patientId, experienceToAdd);
      console.log(`Added ${experienceToAdd} experience for lab conversion`);
    } catch (error) {
      console.error("Error in lab conversion rank trigger:", error);
    }
  },

  /**
   * Triggered when a patient completes a medication intake
   * @param patientId ID of the patient
   * @param isOnTime Whether the medication was taken on time
   */
  async onMedicationTaken(patientId: string, isOnTime: boolean = true) {
    try {
      // Award experience based on whether medication was taken on time
      const experienceToAdd = isOnTime ? 2 : 1;

      await rankService.addPatientExperience(patientId, experienceToAdd);
      console.log(`Added ${experienceToAdd} experience for medication intake`);
    } catch (error) {
      console.error("Error in medication intake rank trigger:", error);
    }
  },

  /**
   * Triggered when a patient completes a checkup
   * @param patientId ID of the patient
   */
  async onCheckupCompleted(patientId: string) {
    try {
      // Award experience for attending a checkup
      const experienceToAdd = 15;

      await rankService.addPatientExperience(patientId, experienceToAdd);
      console.log(`Added ${experienceToAdd} experience for completing checkup`);
    } catch (error) {
      console.error("Error in checkup completion rank trigger:", error);
    }
  },

  /**
   * Triggered when a patient completes a treatment phase
   * @param patientId ID of the patient
   * @param phase The phase that was completed
   */
  async onPhaseCompleted(patientId: string, phase: string) {
    try {
      // Award experience based on the treatment phase completed
      let experienceToAdd = 0;

      if (phase.toLowerCase().includes("intensive")) {
        experienceToAdd = 75; // More experience for completing intensive phase
      } else if (phase.toLowerCase().includes("continuation")) {
        experienceToAdd = 100; // Most experience for completing continuation phase
      } else {
        experienceToAdd = 50; // Default for other phases
      }

      await rankService.addPatientExperience(patientId, experienceToAdd);
      console.log(
        `Added ${experienceToAdd} experience for completing ${phase} phase`
      );
    } catch (error) {
      console.error("Error in phase completion rank trigger:", error);
    }
  },
};
