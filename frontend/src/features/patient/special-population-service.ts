import { db } from "@/lib/firebase";
import {
  DocumentReference,
  updateDoc,
  getDoc,
  serverTimestamp,
  addDoc,
  collection,
} from "firebase/firestore";
import { SpecialPopulation } from "../common/types/models";

/**
 * Service for handling special patient populations
 * - Pediatric patients (age < 18)
 * - Elderly patients (age > 65)
 * - Pregnant patients
 * - Patients with comorbidities (HIV, diabetes, renal/hepatic disease)
 */
export const specialPopulationService = {
  /**
   * Flag a patient as belonging to a special population
   * This will trigger appropriate dosage adjustments and monitoring
   *
   * @param patientRef Reference to patient document
   * @param populationType Type of special population
   * @param details Additional details about the special condition
   */
  async flagSpecialPopulation(
    patientRef: DocumentReference,
    populationType: SpecialPopulation,
    details: string
  ) {
    try {
      // Get current patient data
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        throw new Error("Patient not found");
      }

      const patientData = patientDoc.data();

      // Update patient with special population flag
      await updateDoc(patientRef, {
        special_population_flag: populationType,
        special_population_details: details,
        monitoring_status: "adr_monitoring", // Set to monitor closely
        updated_at: serverTimestamp(),
      });

      // Record in patient timeline
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: patientData.tb_code || "",
        info: `Patient identified as ${populationType} population. Special monitoring and dosage considerations applied.`,
        created_at: serverTimestamp(),
      });

      // Create appropriate reminders for special monitoring
      await this.createSpecialMonitoringReminders(
        patientRef,
        populationType,
        patientData.tb_code || ""
      );

      return {
        success: true,
        message: `Patient flagged as ${populationType}`,
      };
    } catch (error) {
      console.error("Error flagging special population:", error);
      throw error;
    }
  },

  /**
   * Create specialized monitoring reminders for special populations
   */
  async createSpecialMonitoringReminders(
    patientRef: DocumentReference,
    populationType: SpecialPopulation,
    tbCode: string
  ) {
    try {
      const reminderData = {
        patient_ref: patientRef,
        tb_code: tbCode,
        status: "Pending",
        priority: "High",
        created_at: serverTimestamp(),
      };

      // Population-specific reminders
      switch (populationType) {
        case "pediatric":
          await addDoc(collection(db, "reminders"), {
            ...reminderData,
            reminder_type: "PediatricMonitoring",
            due_date: new Date(new Date().setDate(new Date().getDate() + 14)), // 2 weeks
            notes:
              "Pediatric patient check - Assess growth, development, and medication tolerance",
          });
          break;
        case "elderly":
          await addDoc(collection(db, "reminders"), {
            ...reminderData,
            reminder_type: "ElderlyMonitoring",
            due_date: new Date(new Date().setDate(new Date().getDate() + 7)), // 1 week
            notes:
              "Elderly patient check - Monitor renal function, drug interactions, and side effects",
          });
          break;
        case "pregnant":
          await addDoc(collection(db, "reminders"), {
            ...reminderData,
            reminder_type: "PregnancyMonitoring",
            due_date: new Date(new Date().setDate(new Date().getDate() + 7)), // 1 week
            notes:
              "Pregnant patient check - Joint monitoring with prenatal care, monitor LFTs",
          });
          break;
        case "comorbid_diabetes":
          await addDoc(collection(db, "reminders"), {
            ...reminderData,
            reminder_type: "DiabetesMonitoring",
            due_date: new Date(new Date().setDate(new Date().getDate() + 7)), // 1 week
            notes:
              "Diabetic patient check - Monitor blood glucose control and medication interactions",
          });
          break;
        case "comorbid_hiv":
          await addDoc(collection(db, "reminders"), {
            ...reminderData,
            reminder_type: "HIVMonitoring",
            due_date: new Date(new Date().setDate(new Date().getDate() + 7)), // 1 week
            notes:
              "HIV patient check - Monitor ART interactions, CD4 count, and viral load",
          });
          break;
        case "comorbid_renal":
        case "comorbid_hepatic":
          await addDoc(collection(db, "reminders"), {
            ...reminderData,
            reminder_type: "OrganFunctionMonitoring",
            due_date: new Date(new Date().setDate(new Date().getDate() + 7)), // 1 week
            notes: `Patient with ${populationType.replace(
              "comorbid_",
              ""
            )} disease - Monitor organ function and drug levels`,
          });
          break;
      }

      console.log(
        `Created specialized monitoring reminders for ${populationType} patient`
      );
      return true;
    } catch (error) {
      console.error("Error creating special population reminders:", error);
      return false;
    }
  },

  /**
   * Get dosage adjustment recommendations for special populations
   *
   * @param populationType Type of special population
   * @param weight Patient's weight in kg
   * @param medicationName Name of the medication
   */
  getDosageAdjustment(
    populationType: SpecialPopulation,
    weight: number,
    medicationName: string
  ) {
    // Pediatric dosing is weight-based
    if (populationType === "pediatric") {
      switch (medicationName) {
        case "Isoniazid (H)":
          return `${10 * weight}mg daily (10mg/kg)`;
        case "Rifampicin (R)":
          return `${15 * weight}mg daily (15mg/kg)`;
        case "Pyrazinamide (Z)":
          return `${35 * weight}mg daily (35mg/kg)`;
        case "Ethambutol (E)":
          // Ethambutol is generally avoided in young children due to difficulty monitoring visual toxicity
          if (weight < 20) {
            return "Not recommended for children under 5 years - consult pediatric specialist";
          }
          return `${20 * weight}mg daily (20mg/kg)`;
        default:
          return "Consult pediatrician for dosing";
      }
    }

    // Elderly patients may need reduced doses
    if (populationType === "elderly") {
      switch (medicationName) {
        case "Isoniazid (H)":
          return "200-300mg daily (consider reduced dose)";
        case "Rifampicin (R)":
          return "450-600mg daily (weight adjusted)";
        case "Pyrazinamide (Z)":
          return "1000-1500mg daily (may require monitoring)";
        case "Ethambutol (E)":
          return "800mg daily (monitor renal function)";
        default:
          return "Consider dose reduction and close monitoring";
      }
    }

    // For pregnant patients
    if (populationType === "pregnant") {
      switch (medicationName) {
        case "Isoniazid (H)":
          return "300mg daily + pyridoxine 50mg daily";
        case "Rifampicin (R)":
          return "600mg daily (safe in pregnancy)";
        case "Pyrazinamide (Z)":
          return "Use with caution - consult specialist";
        case "Ethambutol (E)":
          return "800mg daily (safe in pregnancy)";
        default:
          return "Consult with specialist for pregnancy-safe dosing";
      }
    }

    // Patients with renal disease
    if (populationType === "comorbid_renal") {
      switch (medicationName) {
        case "Isoniazid (H)":
          return "300mg daily (no adjustment needed)";
        case "Rifampicin (R)":
          return "600mg daily (no adjustment needed)";
        case "Pyrazinamide (Z)":
          return "25-30mg/kg 3x weekly (avoid daily dosing)";
        case "Ethambutol (E)":
          return "15-25mg/kg 3x weekly (avoid daily dosing)";
        default:
          return "Adjust based on creatinine clearance - consult nephrologist";
      }
    }

    // Patients with hepatic disease
    if (populationType === "comorbid_hepatic") {
      switch (medicationName) {
        case "Isoniazid (H)":
          return "Consider reducing to 200mg daily with close LFT monitoring";
        case "Rifampicin (R)":
          return "Consider reducing to 450mg daily with close LFT monitoring";
        case "Pyrazinamide (Z)":
          return "Avoid if possible - high risk of hepatotoxicity";
        case "Ethambutol (E)":
          return "800mg daily (standard dose - safe in liver disease)";
        default:
          return "Consult hepatologist for liver-safe regimen";
      }
    }

    // HIV co-infection
    if (populationType === "comorbid_hiv") {
      switch (medicationName) {
        case "Isoniazid (H)":
          return "300mg daily + pyridoxine 50mg daily (prevents neuropathy)";
        case "Rifampicin (R)":
          return "600mg daily (check for ART interactions)";
        case "Pyrazinamide (Z)":
          return "25mg/kg daily (standard dose)";
        case "Ethambutol (E)":
          return "15mg/kg daily (standard dose)";
        default:
          return "Check for antiretroviral interactions - consult HIV specialist";
      }
    }

    // For other comorbidities
    return "Adjust based on specific comorbidity - consult specialist";
  },

  /**
   * Get monitoring recommendations for special populations
   *
   * @param populationType Type of special population
   */
  getMonitoringRecommendations(populationType: SpecialPopulation): string[] {
    switch (populationType) {
      case "pediatric":
        return [
          "Monthly height and weight to track growth",
          "Regular developmental assessment",
          "Consider crushed tablets or syrup formulations",
          "Higher risk of severe adverse events - monitor closely",
          "Family education for adherence support",
        ];
      case "elderly":
        return [
          "Regular renal function monitoring (every 2 weeks initially)",
          "Monitor for drug interactions with other medications",
          "Assess vision and hearing at baseline and monthly",
          "Lower threshold for dose adjustments if side effects occur",
          "Consider pill organizers for adherence support",
        ];
      case "pregnant":
        return [
          "Coordinate care with prenatal provider",
          "Monthly liver function testing",
          "Pyridoxine (vitamin B6) supplementation with INH",
          "Avoid streptomycin (risk of fetal ototoxicity)",
          "Monthly fetal assessment",
        ];
      case "comorbid_diabetes":
        return [
          "Weekly blood glucose monitoring initially",
          "Rifampicin may affect oral hypoglycemic medications",
          "Higher risk of treatment failure - monitor closely",
          "Consider more frequent sputum monitoring",
          "Nutritional counseling",
        ];
      case "comorbid_hiv":
        return [
          "Check for ART-TB drug interactions",
          "Consider didanosine 2 hours apart from any FQ",
          "Monitor CD4 count monthly",
          "Higher risk of adverse drug reactions",
          "Immune reconstitution inflammatory syndrome (IRIS) monitoring",
        ];
      case "comorbid_renal":
        return [
          "Weekly renal function testing initially",
          "Adjust dosing frequency based on GFR",
          "Monitor drug levels if available",
          "Avoid nephrotoxic combinations",
          "Hydration recommendations",
        ];
      case "comorbid_hepatic":
        return [
          "Weekly liver function testing",
          "Consider regimens without pyrazinamide",
          "Lower threshold to stop therapy with LFT elevation",
          "Avoid alcohol consumption",
          "Monitor for signs of decompensation",
        ];
      default:
        return [
          "Regular assessment of organ function",
          "Monitor for disease-specific complications",
          "Assess for drug interactions",
          "Consider dosage adjustments as needed",
        ];
    }
  },

  /**
   * Get weight-based dosage bands for pediatric TB treatment
   * Following WHO recommendations
   *
   * @param weight Weight in kg
   */
  getPediatricDosageBand(weight: number): {
    weightBand: string;
    hrze: string;
    hr: string;
    tablets: number;
  } {
    if (weight < 5) {
      return {
        weightBand: "<5 kg",
        hrze: "Consult pediatric TB specialist",
        hr: "Consult pediatric TB specialist",
        tablets: 0,
      };
    } else if (weight >= 5 && weight < 8) {
      return {
        weightBand: "5-7 kg",
        hrze: "1 tablet of RHZ (60/30/150) + E 100mg",
        hr: "1 tablet of RH (60/30)",
        tablets: 1,
      };
    } else if (weight >= 8 && weight < 12) {
      return {
        weightBand: "8-11 kg",
        hrze: "2 tablets of RHZ (60/30/150) + E 100mg",
        hr: "2 tablets of RH (60/30)",
        tablets: 2,
      };
    } else if (weight >= 12 && weight < 16) {
      return {
        weightBand: "12-15 kg",
        hrze: "3 tablets of RHZ (60/30/150) + E 100mg",
        hr: "3 tablets of RH (60/30)",
        tablets: 3,
      };
    } else if (weight >= 16 && weight < 25) {
      return {
        weightBand: "16-24 kg",
        hrze: "4 tablets of RHZ (60/30/150) + E 100mg",
        hr: "4 tablets of RH (60/30)",
        tablets: 4,
      };
    } else if (weight >= 25 && weight < 30) {
      return {
        weightBand: "25-29 kg",
        hrze: "3 tablets adult formulation RHZE (150/75/400/275)",
        hr: "3 tablets adult formulation RH (150/75)",
        tablets: 3,
      };
    } else {
      return {
        weightBand: "≥30 kg",
        hrze: "4 tablets adult formulation RHZE (150/75/400/275)",
        hr: "4 tablets adult formulation RH (150/75)",
        tablets: 4,
      };
    }
  },
};
