import { z } from "zod";

// Schema for medication intake
export const medicationIntakeSchema = z.object({
  patient_ref: z.any().optional(), // DocumentReference
  patient_id: z.string().min(1, "Patient is required"),
  tb_code: z.string().min(1, "TB Code is required"),
  treatment_phase_ref: z.any().optional(), // DocumentReference
  medication_name: z.string().min(1, "Medication name is required"),
  dosage: z.string().min(1, "Dosage is required"),
  adherence_status: z.enum(["Pending", "Taken", "Missed"]),
  notes: z.string().optional(),
});

// Type for a medication intake
export type MedicationIntake = z.infer<typeof medicationIntakeSchema>; // Uses DocumentReference for patient_ref and treatment_phase_ref

// Schema for medication intake update
export const medicationIntakeUpdateSchema = z.object({
  id: z.string(),
  adherence_status: z.enum(["Taken", "Missed"]),
  notes: z.string().optional(),
});

// Type for medication intake update
export type MedicationIntakeUpdate = z.infer<
  typeof medicationIntakeUpdateSchema
>;

// Schema for a medication intake record from Firestore
export const medicationIntakeRecordSchema = z.object({
  id: z.string(),
  patient_ref: z.any(), // DocumentReference
  tb_code: z.string(),
  treatment_phase_ref: z.any(), // DocumentReference
  medication_name: z.string(),
  dosage: z.string(),
  intake_time: z.date(),
  intake_time_end: z.date().optional(), // End time for the intake window (1 hour after start)
  adherence_status: z.enum(["Pending", "Taken", "Missed"]),
  video_url: z.string().optional(),
  recorded_by: z.any(), // DocumentReference
  notes: z.string().optional(),
  created_at: z.date().optional(),
  updated_at: z.date().optional(),
});

// Type for a medication intake record
export type MedicationIntakeRecord = z.infer<
  typeof medicationIntakeRecordSchema
>;
