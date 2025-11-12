/**
 * Phase Transition Configuration
 *
 * This configuration defines the rules and requirements for TB treatment phase transitions.
 * It specifies what checkups are required for each phase, when sputum tests are needed,
 * and what actions should be taken based on test results.
 */

/**
 * Central configuration for TB treatment phases and their transition requirements
 */
export const TREATMENT_PHASE_CONFIG = {
  intensive: {
    requiredCheckups: [
      {
        month: 2,
        requiresSputum: true,
        transitionCriteria: {
          negative: {
            nextPhase: "continuation",
            action: "createContinuationPhase",
          },
          positive: {
            nextPhase: "intensive_extension",
            action: "extendIntensivePhase",
          },
        },
      },
      {
        month: 4,
        requiresSputum: true,
        transitionCriteria: {
          negative: {
            nextPhase: "continuation",
            action: "createContinuationPhase",
          },
          positive: {
            nextPhase: "treatment_failure",
            action: "markTreatmentFailure",
          },
        },
      },
    ],
    duration: { months: 2 },
  },
  intensive_extension: {
    requiredCheckups: [
      {
        month: 1, // Month 3 of total treatment
        requiresSputum: false,
      },
      {
        month: 2, // Month 4 of total treatment
        requiresSputum: true,
        transitionCriteria: {
          negative: {
            nextPhase: "continuation",
            action: "createContinuationPhase",
          },
          positive: {
            nextPhase: "treatment_failure",
            action: "markTreatmentFailure",
          },
        },
      },
      {
        month: 4,
        requiresSputum: true,
        transitionCriteria: {
          negative: {
            nextPhase: "continuation",
            action: "createContinuationPhase",
          },
          positive: {
            nextPhase: "treatment_failure",
            action: "markTreatmentFailure",
          },
        },
      },
    ],
    duration: { months: 2 },
  },
  continuation: {
    requiredCheckups: [
      {
        month: 1, // Month 3 or 5 of total treatment
        requiresSputum: false,
      },
      {
        month: 2, // Month 4 or 6 of total treatment
        requiresSputum: false,
      },
      {
        month: 3, // Month 5 or 7 of total treatment
        requiresSputum: false,
      },
      {
        month: 4, // Month 6 or 8 of total treatment (final)
        requiresSputum: true,
        transitionCriteria: {
          negative: { nextPhase: "completed", action: "completeTreatment" },
          positive: {
            nextPhase: "treatment_failure",
            action: "markTreatmentFailure",
          },
        },
      },
      // {
      //   month: 6, // Month 6 or 8 of total treatment (final)
      //   requiresSputum: true,
      //   transitionCriteria: {
      //     negative: { nextPhase: "completed", action: "completeTreatment" },
      //     positive: {
      //       nextPhase: "treatment_failure",
      //       action: "markTreatmentFailure",
      //     },
      //   },
      // },
      {
        month: 8, // Month 6 or 8 of total treatment (final)
        requiresSputum: true,
        transitionCriteria: {
          negative: { nextPhase: "completed", action: "completeTreatment" },
          positive: {
            nextPhase: "treatment_failure",
            action: "markTreatmentFailure",
          },
        },
      },
    ],
    duration: { months: 4 },
  },
};

/**
 * Types for phase transition configuration
 */
export interface PhaseTransitionCriteria {
  nextPhase: string;
  action: string;
}

export interface CheckupRequirement {
  month: number;
  requiresSputum: boolean;
  transitionCriteria?: {
    negative?: PhaseTransitionCriteria;
    positive?: PhaseTransitionCriteria;
    default?: PhaseTransitionCriteria;
  };
}

export interface PhaseConfig {
  requiredCheckups: CheckupRequirement[];
  duration: { months: number };
}

/**
 * Phase transition result interface
 */
export interface PhaseTransitionResult {
  transitionRequired: boolean;
  pendingSputum?: boolean;
  nextPhase?: string;
  action?: string;
  message?: string;
}
