import { z } from "zod";

// Schema for monthly checkup form validation
export const monthlyCheckupSchema = z.object({
  patient_id: z.string().min(1, "Patient is required"),
  tb_code: z.string().min(1, "TB Code is required"),
  checkup_date: z.date(),
  status: z.string().optional(),
  weight: z.number().min(1, "Weight is required"),
  symptom_review: z.string().optional(),
  physical_exam_notes: z.string().optional(),
  adherence_check: z.string().optional(),
  side_effects: z.string().optional(),
  labs_requested: z.string().optional(),
  lab_results_summary: z.string().optional(),
  nutrition_status: z.string().optional(),
  mental_health_notes: z.string().optional(),
  counseling_notes: z.string().optional(),
  followup_plan: z.string().optional(),
  next_checkup_date: z.date().optional().nullable(),
  notes: z.string().optional(),
  linked_reminder_id: z.string().optional().nullable(),
  conducted_by: z
    .string()
    .optional()
    .refine((val) => !val || /^[a-zA-Z\s\-\.]+$/.test(val), {
      message:
        "Conducted by field can only contain letters, spaces, hyphens, and periods",
    }),
  checkup_documentation_files: z.array(z.string().url()).optional(), // Array of Firebase Storage URLs
  // New fields for required lab tests
  required_lab_tests: z.array(z.string()).optional(), // e.g., ["Sputum", "Smear"]
  sputum_test_required: z.boolean().optional().default(false),
  sputum_test_reason: z.string().optional(), // e.g., "Month 2 follow-up - intensive phase evaluation"
  sputum_test_done: z.boolean().optional().default(false),
  sputum_result: z
    .union([z.literal("positive"), z.literal("negative"), z.literal("")])
    .optional(),
  lab_result_ref: z.any().optional(), // DocumentReference to lab_results collection
  // Enhanced sputum test fields (similar to lab-results-form)
  sputum_test_date: z.string().optional(), // Test date for sputum
  sputum_facility_name: z.string().optional(), // Laboratory facility name
  sputum_interpreting_physician: z.string().optional(), // Interpreting physician
  sputum_medical_technologist_name: z.string().optional(), // Medical technologist name
  sputum_medical_technologist_license: z.string().optional(), // Medical technologist license number
  sputum_file_upload: z.string().optional(), // File upload URL for sputum test
  // Additional lab results array (similar to lab-results-form)
  additional_lab_results: z
    .array(
      z.object({
        test_type: z.enum(["Smear", "GeneXpert", "LFT", "CBC"] as const, {
          required_error: "Test type is required",
        }),
        result: z.string().min(1, "Result is required"),
        test_date: z.string().min(1, "Test date is required"),
        facility_name: z.string().min(1, "Facility name is required"),
        interpreting_physician: z
          .string()
          .min(1, "Interpreting physician is required"),
        file_upload: z.string().optional(),
        medical_technologist_name: z
          .string()
          .min(1, "Medical Technologist name is required"),
        medical_technologist_license: z
          .string()
          .min(1, "Medical Technologist license number is required"),
      })
    )
    .optional()
    .default([]),
});

// Type for the form data
export type MonthlyCheckupFormData = z.infer<typeof monthlyCheckupSchema>;

// Schema for a monthly checkup record from Firestore
export const monthlyCheckupRecordSchema = z.object({
  id: z.string(),
  patient_ref: z.any(), // DocumentReference
  tb_code: z.string(),
  healthcare_worker_ref: z.any(), // DocumentReference
  treatment_plan_ref: z.any().optional(), // DocumentReference
  checkup_date: z.date(),
  status: z.string().optional(),
  weight: z.number(),
  symptom_review: z.string().optional(),
  physical_exam_notes: z.string().optional(),
  adherence_check: z.string().optional(),
  side_effects: z.string().optional(),
  labs_requested: z.string().optional(),
  lab_results_summary: z.string().optional(),
  nutrition_status: z.string().optional(),
  mental_health_notes: z.string().optional(),
  counseling_notes: z.string().optional(),
  followup_plan: z.string().optional(),
  next_checkup_date: z.date().optional().nullable(),
  notes: z.string().optional(),
  linked_reminder_id: z.string().optional().nullable(),
  conducted_by: z
    .string()
    .optional()
    .refine((val) => !val || /^[a-zA-Z\s\-\.]+$/.test(val), {
      message:
        "Conducted by field can only contain letters, spaces, hyphens, and periods",
    }),
  checkup_documentation_files: z.array(z.string().url()).optional(), // Array of Firebase Storage URLs
  created_at: z.date().optional(),
  // New fields for required lab tests
  required_lab_tests: z.array(z.string()).optional(),
  sputum_test_required: z.boolean().optional(),
  sputum_test_reason: z.string().optional(),
  sputum_test_done: z.boolean().optional(),
  sputum_result: z
    .union([z.literal("positive"), z.literal("negative"), z.literal("")])
    .optional(),
  lab_result_ref: z.any().optional(), // DocumentReference to lab_results collection
  // Enhanced sputum test fields (similar to lab-results-form)
  sputum_test_date: z.string().optional(), // Test date for sputum
  sputum_facility_name: z.string().optional(), // Laboratory facility name
  sputum_interpreting_physician: z.string().optional(), // Interpreting physician
  sputum_medical_technologist_name: z.string().optional(), // Medical technologist name
  sputum_medical_technologist_license: z.string().optional(), // Medical technologist license number
  sputum_file_upload: z.string().optional(), // File upload URL for sputum test
}); // All Firestore references are DocumentReference

// Type for a monthly checkup record
export type MonthlyCheckupRecord = z.infer<typeof monthlyCheckupRecordSchema>;
