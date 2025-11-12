import { z } from "zod";

// Schema for adverse reaction form validation
export const adverseReactionSchema = z.object({
  patient_ref: z.any(), // DocumentReference
  tb_code: z.string().min(1, "TB Code is required"),
  medication_name: z.string().min(1, "Medication name is required"),
  reaction_description: z.string().min(1, "Reaction description is required"),
  severity: z.enum(["Mild", "Moderate", "Severe"]),
  reported_by: z.any().optional(), // DocumentReference
  reported_at: z.date().optional(),
  action_taken: z.string().optional(),
  resolution: z.string().optional(),
});

// Type for the form data
export type AdverseReactionFormData = z.infer<typeof adverseReactionSchema>;

// Schema for form submission (slightly different from database schema)
export const adverseReactionFormSchema = z.object({
  patient_id: z.string().min(1, "Patient is required"),
  tb_code: z.string().min(1, "TB Code is required"),
  medication_name: z.string().min(1, "Medication name is required"),
  reaction_description: z.string().min(1, "Reaction description is required"),
  severity: z.enum(["Mild", "Moderate", "Severe"]),
  action_taken: z.string().optional(),
  resolution: z.string().optional(),
});

// Type for the form submission
export type AdverseReactionSubmitData = z.infer<
  typeof adverseReactionFormSchema
>;

// Schema for an adverse reaction record from Firestore
export const adverseReactionRecordSchema = z.object({
  id: z.string(),
  patient_ref: z.any(), // DocumentReference
  tb_code: z.string(),
  medication_name: z.string(),
  reaction_description: z.string(),
  severity: z.enum(["Mild", "Moderate", "Severe"]),
  reported_by: z.any(), // DocumentReference
  reported_at: z.date(),
  action_taken: z.string().optional(),
  resolution: z.string().optional(),
  created_at: z.date().optional(),
});

// Type for an adverse reaction record
export type AdverseReactionRecord = z.infer<typeof adverseReactionRecordSchema>;
