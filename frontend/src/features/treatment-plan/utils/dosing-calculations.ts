/**
 * Official DS-TB Dosing Calculations based on WHO/DOH Guidelines
 * Separated from main treatment-plan-service for better maintainability
 */

// Official DS-TB Dosing Guidelines (WHO/DOH Standard)
const ADULT_DOSING_TABLE = {
  "25-37": { intensive: 2, continuation: 2 },
  "38-54": { intensive: 3, continuation: 3 },
  "55-70": { intensive: 4, continuation: 4 },
  "70+": { intensive: 5, continuation: 5 },
};

const PEDIATRIC_DOSING_TABLE = {
  "4-7": {
    intensive_rhz: 1,
    intensive_etham: 1,
    continuation_rh: 1,
  },
  "8-11": {
    intensive_rhz: 2,
    intensive_etham: 2,
    continuation_rh: 2,
  },
  "12-15": {
    intensive_rhz: 3,
    intensive_etham: 3,
    continuation_rh: 3,
  },
  "16-24": {
    intensive_rhz: 4,
    intensive_etham: 4,
    continuation_rh: 4,
  },
};

// Standard medication formulations
const MEDICATION_FORMULATIONS = {
  adult: {
    intensive: "RHZE (150/75/400/275 mg)",
    continuation: "RH (150/75 mg)",
  },
  pediatric: {
    intensive_rhz: "RHZ (75/50/150 mg)",
    intensive_etham: "Ethambutol (100 mg/tab)",
    continuation: "RH (75/50 mg)",
  },
};

/**
 * Calculate standard dosing based on official DS-TB guidelines
 * @param weight Patient weight in kg
 * @param phase Treatment phase (intensive or continuation)
 * @returns Dosing information with tablet counts and formulations
 */
export function calculateStandardDosing(
  weight: number,
  phase: "intensive" | "continuation"
) {
  console.log("🔍 DEBUG calculateStandardDosing - Input:", { weight, phase });

  // Input validation
  if (typeof weight !== 'number' || isNaN(weight) || weight <= 0) {
    const error = `Invalid weight for dosing calculation: ${weight}. Weight must be a positive number.`;
    console.error("❌ ERROR calculateStandardDosing:", error);
    throw new Error(error);
  }

  if (!phase || (phase !== "intensive" && phase !== "continuation")) {
    const error = `Invalid treatment phase: ${phase}. Must be "intensive" or "continuation".`;
    console.error("❌ ERROR calculateStandardDosing:", error);
    throw new Error(error);
  }

  const isAdult = weight >= 25;
  console.log("🔍 DEBUG calculateStandardDosing - isAdult:", isAdult);

  if (isAdult) {
    // Adult dosing based on Table 7
    let weightBand: string;
    if (weight >= 25 && weight <= 37) weightBand = "25-37";
    else if (weight >= 38 && weight <= 54) weightBand = "38-54";
    else if (weight >= 55 && weight <= 70) weightBand = "55-70";
    else weightBand = "70+";

    const dosing =
      ADULT_DOSING_TABLE[weightBand as keyof typeof ADULT_DOSING_TABLE];
    const tabletCount = dosing[phase];
    const formulation = MEDICATION_FORMULATIONS.adult[phase];

    const result = {
      isAdult: true,
      weightBand,
      tabletCount,
      formulation,
      medications: [
        {
          name: `FDC ${formulation}`,
          dosage: `${tabletCount} tablet(s) once daily`,
          tablets_per_dose: tabletCount,
        },
      ],
    };

    console.log(
      "🔍 DEBUG calculateStandardDosing - Adult result:",
      JSON.stringify(result, null, 2)
    );
    return result;
  } else {
    // Pediatric dosing based on Table 8
    let weightBand: string;
    if (weight >= 4 && weight <= 7) weightBand = "4-7";
    else if (weight >= 8 && weight <= 11) weightBand = "8-11";
    else if (weight >= 12 && weight <= 15) weightBand = "12-15";
    else if (weight >= 16 && weight <= 24) weightBand = "16-24";
    else if (weight < 4) {
      // Weight less than 4 kg - use minimum pediatric dosing as fallback
      console.warn(
        `Weight ${weight}kg is below minimum pediatric range (<4kg). Using minimum pediatric dosing.`
      );
      weightBand = "4-7"; // Assign to weightBand to use in PEDIATRIC_DOSING_TABLE lookup
    } else {
      // Handle any other edge cases (weight > 24 but < 25)
      console.warn(
        `Weight ${weight}kg falls in gap between pediatric and adult ranges. Using minimum adult dosing.`
      );
      // For weights between 24-25kg, use adult dosing
      const adultDosing = ADULT_DOSING_TABLE["25-37"];
      const tabletCount = adultDosing[phase];
      const formulation = MEDICATION_FORMULATIONS.adult[phase];

      const result = {
        isAdult: true,
        weightBand: "25-37", // Explicitly set adult weight band
        tabletCount,
        formulation,
        medications: [
          {
            name: `FDC ${formulation}`,
            dosage: `${tabletCount} tablet(s) once daily`,
            tablets_per_dose: tabletCount,
          },
        ],
      };
      console.log(
        "🔍 DEBUG calculateStandardDosing - Pediatric edge case (24-25kg) returning Adult Dosing:",
        JSON.stringify(result, null, 2)
      );
      return result;
    }

    const dosing =
      PEDIATRIC_DOSING_TABLE[weightBand as keyof typeof PEDIATRIC_DOSING_TABLE];

    // Ensure dosing is found for the weightBand
    if (!dosing) {
      const errorMsg = `❌ ERROR calculateStandardDosing: No pediatric dosing found for weightBand: ${weightBand} (weight: ${weight}kg).`;
      console.error(errorMsg);
      throw new Error(errorMsg);
    }

    if (phase === "intensive") {
      const result = {
        isAdult: false,
        weightBand,
        tabletCount: dosing.intensive_rhz,
        formulation: MEDICATION_FORMULATIONS.pediatric.intensive_rhz,
        medications: [
          {
            name: `FDC ${MEDICATION_FORMULATIONS.pediatric.intensive_rhz}`,
            dosage: `${dosing.intensive_rhz} tablet(s) once daily`,
            tablets_per_dose: dosing.intensive_rhz,
          },
          {
            name: `${MEDICATION_FORMULATIONS.pediatric.intensive_etham}`,
            dosage: `${dosing.intensive_etham} tablet(s) once daily`,
            tablets_per_dose: dosing.intensive_etham,
          },
        ],
      };

      console.log(
        "🔍 DEBUG calculateStandardDosing - Pediatric intensive result:",
        JSON.stringify(result, null, 2)
      );
      return result;
    } else {
      return {
        isAdult: false,
        weightBand,
        tabletCount: dosing.continuation_rh,
        formulation: MEDICATION_FORMULATIONS.pediatric.continuation,
        medications: [
          {
            name: `FDC ${MEDICATION_FORMULATIONS.pediatric.continuation}`,
            dosage: `${dosing.continuation_rh} tablet(s) once daily`,
            tablets_per_dose: dosing.continuation_rh,
          },
        ],
      };
    }
  }
}

/**
 * Get weight band string for given weight
 * @param weight Patient weight in kg
 * @returns Weight band string
 */
export function getWeightBandForWeight(weight: number): string {
  if (weight >= 25) {
    // Adult weight bands
    if (weight >= 25 && weight <= 37) return "25-37";
    else if (weight >= 38 && weight <= 54) return "38-54";
    else if (weight >= 55 && weight <= 70) return "55-70";
    else return "70+";
  } else {
    // Pediatric weight bands
    if (weight >= 4 && weight <= 7) return "4-7";
    else if (weight >= 8 && weight <= 11) return "8-11";
    else if (weight >= 12 && weight <= 15) return "12-15";
    else if (weight >= 16 && weight <= 24) return "16-24";
    else return "under-4";
  }
}

// Export dosing tables for reference
export const DOSING_GUIDELINES = {
  ADULT_DOSING_TABLE,
  PEDIATRIC_DOSING_TABLE,
  MEDICATION_FORMULATIONS,
};
