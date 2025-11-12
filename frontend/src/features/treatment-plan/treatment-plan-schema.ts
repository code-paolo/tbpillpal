import { z } from "zod";
import { DocumentReference } from "firebase/firestore";

// Base object schema without refinements
const baseObjectSchema = z.object({
  patient_ref: z.custom<DocumentReference>((val) => !!val, {
    message: "Patient reference is required",
  }),
  tb_code: z.string().min(1, "TB Code is required"),
  regimen_ref: z.custom<DocumentReference>((val) => !!val, {
    message: "Regimen reference is required",
  }),
  healthcare_worker_ref: z.custom<DocumentReference>((val) => !!val, {
    message: "Healthcare worker reference is required",
  }),
  start_date: z.string().refine((date) => !isNaN(new Date(date).getTime()), {
    message: "Valid start date is required",
  }),
  end_date: z.string().refine((date) => !isNaN(new Date(date).getTime()), {
    message: "Valid end date is required",
  }),
  status: z.enum(["Ongoing", "Completed", "Abandoned", "Failed"], {
    required_error: "Status is required",
  }),
  notes: z.string().optional(),
  relapse_reference_ref: z.custom<DocumentReference | null>().optional(),
  current_weight: z
    .string()
    .min(1, "Weight is required")
    .transform((val) => {
      const num = parseFloat(val);
      if (isNaN(num) || num <= 0) {
        throw new Error("Weight must be a positive number");
      }
      if (num < 4) {
        throw new Error("Weight must be at least 4kg for TB treatment");
      }
      if (num > 200) {
        throw new Error("Weight cannot exceed 200kg");
      }
      return num;
    }),
  is_adult_dosing: z.boolean().optional().default(false),
});

// Form schema for React Hook Form validation (excludes fields handled separately)
export const treatmentPlanFormSchema = baseObjectSchema.refine(
  (data) => {
    const startDate = new Date(data.start_date);
    const endDate = new Date(data.end_date);
    return endDate > startDate;
  },
  {
    message: "End date must be after start date",
    path: ["end_date"],
  }
);

// Complete schema for treatment plan data (includes all fields)
export const treatmentPlanSchema = baseObjectSchema
  .extend({
    prescribed_by_name: z
      .string()
      .min(1, "Prescribing physician name is required"),
    prescription_proof_url: z.string().url().optional(),
  })
  .refine(
    (data) => {
      const startDate = new Date(data.start_date);
      const endDate = new Date(data.end_date);
      return endDate > startDate;
    },
    {
      message: "End date must be after start date",
      path: ["end_date"],
    }
  );

export type TreatmentPlanFormData = z.infer<typeof treatmentPlanSchema>;
