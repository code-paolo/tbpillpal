import { z } from "zod";

export const screeningSchema = z.object({
  patient_ref: z.string().min(1, "Patient reference is required"),
  tb_code: z.string().min(1, "TB Code is required"),
  healthcare_worker_ref: z
    .string()
    .min(1, "Healthcare worker reference is required"),
  has_cough: z.boolean().default(false),
  has_unexplained_fever: z.boolean().default(false),
  has_unexplained_weightloss: z.boolean().default(false),
  has_nightsweats: z.boolean().default(false),
  additional_info: z.string().optional(),
  tb_classification: z.string().optional(),
  is_presumptive_tb: z.boolean().optional(),
});

export const screeningResultSchema = z.object({
  screening_id: z.string(),
  result: z.enum(["positive", "negative", "pending"]),
  recommendation: z.string().optional(),
  performed_by: z.string().min(1, "Healthcare worker reference is required"),
  performed_at: z.date(),
});

export type Screening = z.infer<typeof screeningSchema>;
export type ScreeningResult = z.infer<typeof screeningResultSchema>;
