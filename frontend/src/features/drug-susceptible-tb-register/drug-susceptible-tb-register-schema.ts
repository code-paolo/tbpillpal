import { z } from "zod";

// Schema for drug-susceptible TB register form data
export const drugSusceptibleTbRegisterSchema = z
  .object({
    // Basic TB Case Information
    tb_case_number: z.string().min(1, "TB Case Number is required"),
    screening_date: z.date(),
    notification_date: z.date(),
    treatment_start_date: z.date(),

    // Patient Demographics
    patient_name: z.string().min(1, "Full name is required"),
    date_of_birth: z.date(),
    age: z.number().min(0).max(120),
    sex: z.enum(["male", "female"]),

    // Contact Information
    address: z.object({
      street: z.string().optional(),
      barangay: z.string().min(1, "Barangay is required"),
      city_municipality: z.string().min(1, "City/Municipality is required"),
      province: z.string().min(1, "Province is required"),
      region: z.enum([
        "NCR",
        "CAR",
        "REGION_I",
        "REGION_II",
        "REGION_III",
        "REGION_IV-A",
        "REGION_IV-B",
        "REGION_V",
        "REGION_VI",
        "REGION_VII",
        "REGION_VIII",
        "REGION_IX",
        "REGION_X",
        "REGION_XI",
        "REGION_XII",
        "REGION_XIII",
        "BARMM",
      ]),
    }),
    contact_number: z.string().optional(),

    // Source and Mode of Screening
    patient_source: z.enum([
      "community_screening",
      "health_facility",
      "self_referral",
      "contact_tracing",
      "private_sector",
      "other",
    ]),
    patient_source_other: z.string().optional(),

    mode_of_screening: z.enum([
      "passive",
      "active",
      "enhanced_case_finding",
      "other",
    ]),
    mode_of_screening_other: z.string().optional(),

    // TB Classification
    anatomical_site: z.enum(["pulmonary", "extrapulmonary", "both"]),
    extrapulmonary_site: z.string().optional(),

    registration_group: z.enum([
      "new",
      "relapse",
      "treatment_after_failure",
      "treatment_after_loss_to_follow_up",
      "transfer_in",
      "other",
    ]),
    registration_group_other: z.string().optional(),

    tb_bacteriological_status: z.enum([
      "bacteriologically_confirmed",
      "clinically_diagnosed",
    ]),

    // Treatment Details
    treatment_regimen: z.enum(["2HRZE_4HR", "2HRZE_10HR", "2HRZ_4HR", "other"]),
    treatment_regimen_other: z.string().optional(),

    treatment_end_date: z.date().optional(),

    number_of_contacts: z.number().min(0).optional(),

    // Health Status
    hiv_status: z.enum(["positive", "negative", "unknown", "not_tested"]),
    hiv_test_date: z.date().optional(),

    dm_status: z.enum(["positive", "negative", "unknown", "not_tested"]),
    dm_test_date: z.date().optional(),

    // Treatment Location and Support
    treatment_location: z.string().min(1, "Treatment location is required"),
    treatment_supporter_type: z.enum([
      "health_worker",
      "family_member",
      "community_volunteer",
      "none",
      "other",
    ]),
    treatment_supporter_name: z.string().optional(),

    // Laboratory Tests
    xpert_mtb_rif: z
      .object({
        result: z.enum([
          "Not_done",
          "MTB_not_detected",
          "MTB_detected_Rif_resistance_not_detected",
          "MTB_detected_Rif_resistance_detected",
          "MTB_detected_Rif_resistance_indeterminate",
          "Invalid_Error_No_result",
        ]),
        date: z.date().optional(),
      })
      .default({
        result: "Not_done",
      }),

    tb_smear_microscopy: z
      .array(
        z.object({
          result: z.enum([
            "Not_done",
            "Negative",
            "Scanty_(1-9_AFB)",
            "1+",
            "2+",
            "3+",
          ]),
          month: z.enum([
            "Baseline",
            "Month_2",
            "Month_3",
            "Month_5",
            "End_of_treatment",
            "Other",
          ]),
          date: z.date().optional(),
        })
      )
      .default([]),

    // Other Tests
    chest_xray: z
      .object({
        result: z.enum([
          "Not_done",
          "Normal",
          "Suggestive_of_TB",
          "Other_pathology",
        ]),
        date: z.date().optional(),
      })
      .default({
        result: "Not_done",
      }),

    other_tests: z
      .array(
        z.object({
          test_name: z.string(),
          result: z.string(),
          date: z.date().optional(),
        })
      )
      .default([]),

    // Treatment Outcome
    treatment_outcome: z
      .enum([
        "cured",
        "treatment_completed",
        "treatment_failed",
        "died",
        "lost_to_follow_up",
        "not_evaluated",
        "ongoing",
      ])
      .default("ongoing"),

    outcome_date: z.date().optional(),

    // Remarks
    remarks: z.string().optional(),

    // Special Populations (for filtering and analytics)
    special_population: z
      .object({
        indigenous: z.boolean().default(false),
        pregnant: z.boolean().default(false),
        pwd: z.boolean().default(false),
        health_worker: z.boolean().default(false),
        diabetic: z.boolean().default(false),
        prisoner: z.boolean().default(false),
        elderly: z.boolean().default(false),
        child: z.boolean().default(false),
        plhiv: z.boolean().default(false),
      })
      .default({}),
  })
  .refine(
    (data) => {
      // Require other field if patient source is "other"
      if (data.patient_source === "other" && !data.patient_source_other) {
        return false;
      }
      return true;
    },
    {
      message: "Please specify the other patient source",
      path: ["patient_source_other"],
    }
  )
  .refine(
    (data) => {
      // Require other field if mode of screening is "other"
      if (data.mode_of_screening === "other" && !data.mode_of_screening_other) {
        return false;
      }
      return true;
    },
    {
      message: "Please specify the other mode of screening",
      path: ["mode_of_screening_other"],
    }
  )
  .refine(
    (data) => {
      // Require extrapulmonary site if site of disease includes extrapulmonary
      if (
        (data.anatomical_site === "extrapulmonary" ||
          data.anatomical_site === "both") &&
        !data.extrapulmonary_site
      ) {
        return false;
      }
      return true;
    },
    {
      message: "Please specify the extrapulmonary site",
      path: ["extrapulmonary_site"],
    }
  )
  .refine(
    (data) => {
      // Require other regimen details if treatment is "other"
      if (data.treatment_regimen === "other" && !data.treatment_regimen_other) {
        return false;
      }
      return true;
    },
    {
      message: "Please specify the other treatment regimen",
      path: ["treatment_regimen_other"],
    }
  )
  .refine(
    (data) => {
      // Require registration group other if registration group is "other"
      if (
        data.registration_group === "other" &&
        !data.registration_group_other
      ) {
        return false;
      }
      return true;
    },
    {
      message: "Please specify the other registration group",
      path: ["registration_group_other"],
    }
  );

// Export type for the form data
export type DrugSusceptibleTbRegisterData = z.infer<
  typeof drugSusceptibleTbRegisterSchema
>;

// Default values for the form
export const defaultDrugSusceptibleTbRegisterValues: Partial<DrugSusceptibleTbRegisterData> =
  {
    screening_date: new Date(),
    notification_date: new Date(),
    treatment_start_date: new Date(),
    date_of_birth: new Date(Date.now() - 18 * 365 * 24 * 60 * 60 * 1000), // Default to 18 years ago

    special_population: {
      indigenous: false,
      pregnant: false,
      pwd: false,
      health_worker: false,
      diabetic: false,
      prisoner: false,
      elderly: false,
      child: false,
      plhiv: false,
    },

    xpert_mtb_rif: {
      result: "Not_done",
    },

    tb_smear_microscopy: [],

    chest_xray: {
      result: "Not_done",
    },

    other_tests: [],

    treatment_outcome: "ongoing",
  };
