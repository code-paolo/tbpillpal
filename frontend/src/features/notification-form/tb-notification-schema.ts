import { z } from "zod";

// Schema for the TB Notification Form
export const tbNotificationFormSchema = z.object({
  // Header Section
  notification_reason: z.enum([
    "new_diagnosis",
    "update_treatment",
    "final_outcome",
  ]),
  facility_name: z.string().min(1, "Facility name is required"),
  ntp_facility_code: z.string().min(1, "Facility code is required"),
  province: z.string().min(1, "Province is required"),
  region: z.string().min(1, "Region is required"),
  signature: z.string().min(1, "Patient signature is required"),

  // A. Patient Demographics
  surname: z.string().min(1, "Surname is required"),
  given_name: z.string().min(1, "Given name is required"),
  middle_name: z.string().optional(),
  name_extension: z.string().optional(),
  date_of_birth: z.date({
    required_error: "Date of birth is required",
  }),
  age_years: z.number().min(0).max(120),
  age_months: z.number().min(0).max(11),
  sex: z.enum(["M", "F"]),
  civil_status: z.enum([
    "Single",
    "Married",
    "Widowed",
    "Separated",
    "Divorced",
  ]),

  // Address
  house_no: z.string().optional(),
  street: z.string().optional(),
  barangay: z.string().min(1, "Barangay is required"),
  city: z.string().min(1, "City/Municipality is required"),
  address_province: z.string().min(1, "Province is required"),
  address_region: z.string().min(1, "Region is required"),
  zip_code: z.string().regex(/^\d{4}$/, "Zip code must be 4 digits"),

  // Contact Info
  contact_number: z
    .string()
    .regex(/^(\+63|0)\d{10}$/, "Please enter a valid phone number"),
  nationality: z.string().min(1, "Nationality is required"),
  philhealth_number: z
    .string()
    .regex(/^\d{12}$/, "PhilHealth number must be 12 digits")
    .optional(),

  // B. Laboratory Tests
  laboratory_tests: z
    .array(
      z.object({
        test_type: z.enum([
          "xpert_mtb_rif",
          "ultra",
          "smear_microscopy",
          "chest_xray",
          "tuberculin_skin_test",
          "other",
        ]),
        other_test_name: z.string().optional(),
        collection_date: z.date().optional(),
        examination_date: z.date().optional(),
        reading_date: z.date().optional(),
        result: z.string().optional(),
      })
    )
    .min(1, "At least one laboratory test is required"),

  // C. Diagnosis
  diagnosis_type: z.enum(["TB_disease", "TB_infection"]),
  diagnosis_date: z.date({
    required_error: "Diagnosis date is required",
  }),
  notification_date: z.date({
    required_error: "Notification date is required",
  }),
  tb_case_number: z.string().min(1, "TB/TPT case number is required"),
  attending_physician: z.string().min(1, "Attending physician is required"),

  // Referral
  referred_to: z
    .object({
      name: z.string().optional(),
      address: z.string().optional(),
      facility_code: z.string().optional(),
      province: z.string().optional(),
      region: z.string().optional(),
    })
    .optional(),

  // D. TB Disease Classification
  bacteriological_status: z.enum([
    "bacteriologically_confirmed",
    "clinically_diagnosed",
  ]),

  drug_resistance_status: z.enum([
    "drug_susceptible",
    "bacteriologically_confirmed_rr",
    "bacteriologically_confirmed_mdr",
    "bacteriologically_confirmed_xdr",
    "clinically_diagnosed_mdr",
    "other_drug_resistant",
    "unknown",
  ]),

  registration_group: z.enum([
    "new",
    "treatment_after_failure",
    "relapse",
    "previously_treated_outcome_unknown",
    "treatment_after_lost_to_followup",
  ]),

  anatomical_site: z.enum(["pulmonary", "extrapulmonary"]),
  extrapulmonary_site: z.string().optional(),

  // E. Diagnosis (Regimen)
  regimen_start: z.enum(["2HRZE_4HR", "6H", "3HR", "other"]),
  regimen_start_other: z.string().optional(),
  itr: z.string().optional(),
  treatment_start_date: z.date({
    required_error: "Treatment start date is required",
  }),
  regimen_end: z.string().optional(),

  // F. Treatment Outcome
  outcome: z
    .enum([
      "cured",
      "treatment_completed",
      "failed",
      "died",
      "lost_to_followup",
    ])
    .optional(),
  outcome_date: z.date().optional(),
  outcome_reason: z.string().optional(),
});

// Extend the TB Notification Form schema with Firestore references
export const extendedTbNotificationFormSchema = tbNotificationFormSchema.extend({
  patient_ref: z.any(), // DocumentReference
  reported_by: z.any(), // DocumentReference
});

// Type for the TB Notification Form
export type TbNotificationFormData = z.infer<typeof extendedTbNotificationFormSchema>;

// Default values for the form
export const defaultTbNotificationFormValues: Partial<TbNotificationFormData> =
  {
    laboratory_tests: [
      {
        test_type: "xpert_mtb_rif",
        collection_date: undefined,
        examination_date: undefined,
        reading_date: undefined,
        result: "",
      },
    ],
    notification_date: new Date(),
  };
