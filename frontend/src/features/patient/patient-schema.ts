import { z } from "zod";
import { DocumentReference, Timestamp } from "firebase/firestore";

// Helper function to validate names (only letters, spaces, hyphens, apostrophes, and periods)
const nameRegex = /^[a-zA-ZÀ-ÿĀ-žА-я\s\-'.]+$/;
const validateName = (name: string) => {
  if (!name || name.trim().length === 0) return false;
  if (name.trim().length < 2) return false;
  if (name.trim().length > 50) return false;
  if (!nameRegex.test(name.trim())) return false;
  // Check for consecutive spaces or special characters
  if (/\s{2,}/.test(name) || /[-'.]{2,}/.test(name)) return false;
  // Name shouldn't start or end with special characters
  if (/^[-'.\s]|[-'.\s]$/.test(name.trim())) return false;
  return true;
};

// Password strength validation
export const validatePasswordStrength = (password: string) => {
  if (password.length < 8)
    return {
      isValid: false,
      message: "Password must be at least 8 characters long",
      strength: 0,
    };
  if (password.length > 128)
    return {
      isValid: false,
      message: "Password must not exceed 128 characters",
      strength: 0,
    };

  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasSpecialChar = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password);

  const criteriaMet = [
    hasUpperCase,
    hasLowerCase,
    hasNumbers,
    hasSpecialChar,
  ].filter(Boolean).length;

  // Calculate strength score
  let strength = 0;
  if (password.length >= 8) strength += 1;
  if (password.length >= 12) strength += 1;
  if (hasUpperCase) strength += 1;
  if (hasLowerCase) strength += 1;
  if (hasNumbers) strength += 1;
  if (hasSpecialChar) strength += 1;

  if (criteriaMet < 3) {
    return {
      isValid: false,
      message:
        "Password must contain at least 3 of the following: uppercase letter, lowercase letter, number, special character",
      strength: Math.min(strength, 2),
    };
  }

  return { isValid: true, message: "", strength: Math.min(strength, 5) };
};

// User schema based on the database structure
export const userSchema = z
  .object({
    first_name: z
      .string()
      .min(1, "First name is required")
      .refine(validateName, {
        message:
          "First name must contain only letters, spaces, hyphens, apostrophes, and periods (2-50 characters)",
      }),
    middle_name: z
      .string()
      .optional()
      .refine(
        (val) => {
          if (!val || val.trim() === "") return true; // Optional field
          return validateName(val);
        },
        {
          message:
            "Middle name must contain only letters, spaces, hyphens, apostrophes, and periods (2-50 characters)",
        }
      ),
    last_name: z.string().min(1, "Last name is required").refine(validateName, {
      message:
        "Last name must contain only letters, spaces, hyphens, apostrophes, and periods (2-50 characters)",
    }),
    suffix: z.string().optional(),
    sex: z.enum(["Male", "Female"]),
    birth_date: z.string().refine(
      (date) => {
        if (!date || date.trim() === "") return false;
        const parsedDate = new Date(date);
        if (isNaN(parsedDate.getTime())) return false;
        // Check if birth date is in the future
        if (parsedDate > new Date()) return false;
        // Check if birth date is reasonable (not more than 150 years ago)
        const minDate = new Date();
        minDate.setFullYear(minDate.getFullYear() - 150);
        if (parsedDate < minDate) return false;
        return true;
      },
      {
        message: "Please enter a valid birth date that is not in the future",
      }
    ),
    email_address: z
      .string()
      .email("Invalid email address")
      .min(5, "Email address is too short")
      .max(254, "Email address is too long")
      .refine(
        (email) => {
          // Additional email validation
          const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
          return emailRegex.test(email);
        },
        {
          message: "Please enter a valid email address",
        }
      ),
    contact_number: z
      .string()
      .min(1, "Contact number is required")
      .max(11, "Contact number must not exceed 11 characters"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .refine((password) => validatePasswordStrength(password).isValid, {
        message: "Password does not meet security requirements",
      }),
    confirm_password: z.string().min(1, "Please confirm your password"),
    house_no: z
      .string()
      .min(1, "House number is required")
      .refine(
        (val) => {
          return (
            /^[a-zA-Z0-9\s\-#.]+$/.test(val.trim()) && val.trim().length <= 20
          );
        },
        {
          message:
            "House number can only contain letters, numbers, spaces, hyphens, hash, and periods (max 20 characters)",
        }
      ),
    street: z
      .string()
      .min(1, "Street is required")
      .refine(
        (val) => {
          return (
            /^[a-zA-ZÀ-ÿĀ-žА-я0-9\s\-'.#]+$/.test(val.trim()) &&
            val.trim().length >= 2 &&
            val.trim().length <= 100
          );
        },
        {
          message:
            "Street must contain only letters, numbers, spaces, and common punctuation (2-100 characters)",
        }
      ),
    barangay: z.string().min(1, "Barangay is required"),
    city: z.string().min(1, "City is required"),
    province: z.string().min(1, "Province is required"),
    user_type: z.enum(["admin", "healthcare_worker", "patient"]),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords don't match",
    path: ["confirm_password"],
  });

// Patient schema
export const patientSchema = z.object({
  user: userSchema,
  patient_type: z.enum(["new", "returning", "referred"]),
  tb_code: z.string().optional(), // Generated on the server side
  experience: z.number().default(0),
});

// Patient screening schema
export const screeningSchema = z.object({
  patient_ref: z.any(), // DocumentReference
  tb_code: z.string(),
  healthcare_worker_ref: z.any(), // DocumentReference
  has_cough: z.boolean(),
  has_unexplained_fever: z.boolean(),
  has_unexplained_weightloss: z.boolean(),
  has_nightsweats: z.boolean(),
  additional_info: z.string().optional(),
});

// Patient types
export type UserType = z.infer<typeof userSchema>;
export type PatientType = z.infer<typeof patientSchema>;
export type ScreeningType = z.infer<typeof screeningSchema>;

// User interface
export interface User {
  first_name: string;
  middle_name?: string;
  last_name: string;
  suffix: string;
  sex: string;
  birth_date: Date;
  email_address: string;
  contact_number: string;
  house_no: string;
  street: string;
  barangay: string;
  city: string;
  province: string;
  user_type: "admin" | "healthcare_worker" | "patient";
  created_at: Timestamp;
  updated_at: Timestamp;
}

// Patient interface
export interface Patient {
  id: string;
  tb_code: string;
  patient_type: string; // enum: new, returning, referred
  experience: number;
  rank_ref?: DocumentReference;
  user_ref: DocumentReference;
  created_at?: Timestamp | Date;
  updated_at?: Timestamp | Date;
  streak?: number;
  status?: "active" | "deceased" | "transferred" | "lost_to_followup";
  date_of_death?: Timestamp | Date;
  // User fields - populated from the users collection
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  suffix?: string;
  sex?: string;
  birth_date?: Timestamp | Date;
  email_address?: string;
  contact_number?: string;
  house_no?: string;
  street?: string;
  barangay?: string;
  city?: string;
  province?: string;
}

// Screening interface
export interface Screening {
  patient_ref: DocumentReference;
  tb_code: string;
  healthcare_worker_ref: DocumentReference;
  has_cough: boolean;
  has_unexplained_fever: boolean;
  has_unexplained_weightloss: boolean;
  has_nightsweats: boolean;
  additional_info?: string;
  created_at: Timestamp;
}

// Treatment Plan interface
export interface TreatmentPlan {
  patient_ref: DocumentReference;
  tb_code: string;
  regimen_ref: DocumentReference;
  start_date: Date;
  end_date: Date;
  status: "Ongoing" | "Completed" | "Abandoned" | "Failed";
  prescribed_by: DocumentReference;
  notes?: string;
  relapse_reference_ref?: DocumentReference;
}

// Treatment Phase interface
export interface TreatmentPhase {
  treatment_plan_ref: string;
  tb_code: string;
  phase_name: "Intensive" | "Continuation";
  phase_number: number;
  start_date: Date;
  end_date: Date;
  treatment_status: "Ongoing" | "Completed" | "Pending";
  description?: string;
  outcome?: "Cure" | "Completed" | "Failed";
  outcome_definition?: string;
}

// Medication Intake interface
export interface MedicationIntake {
  patient_ref: DocumentReference;
  tb_code: string;
  treatment_phase_ref: DocumentReference;
  medication_name: string;
  dosage: string;
  intake_time: Date;
  adherence_status: "Pending" | "Missed" | "Taken";
  video_url?: string;
  recorded_by: DocumentReference;
  created_at?: Date;
  updated_at?: Date;
}

// Monthly Checkup interface
export interface MonthlyCheckup {
  patient_ref: DocumentReference;
  tb_code: string;
  healthcare_worker_ref: DocumentReference;
  checkup_date: Date;
  weight: number;
  symptom_review?: string;
  physical_exam_notes?: string;
  adherence_check?: string;
  side_effects?: string;
  labs_requested?: string;
  lab_results_summary?: string;
  nutrition_status?: string;
  mental_health_notes?: string;
  counseling_notes?: string;
  followup_plan?: string;
  next_checkup_date?: Date;
  notes?: string;
  created_at?: Date;
}

// Lab Results interface
export interface LabResults {
  patient_ref: DocumentReference;
  tb_code: string;
  test_type: string; // enum: Sputum, GeneXpert, LFT, CBC, HIV
  result: string;
  test_date: Date;
  tested_by: string;
  file_upload?: string;
  medical_technologist_name: string;
  medical_technologist_license: string;
}

// Adverse Reaction interface
export interface AdverseReaction {
  patient_ref: DocumentReference;
  tb_code: string;
  medication_name: string;
  reaction_description: string;
  severity: string; // enum: Mild, Moderate, Severe
  reported_by: DocumentReference;
  reported_at: Date;
}

// Patient Recovery Journey interface
export interface PatientRecoveryJourney {
  patient_ref: DocumentReference;
  tb_code: string;
  recovery_score: number;
  recovery_subject: string;
  recovery_description: string;
  created_at: Timestamp;
}

// Patient Weights interface
export interface PatientWeights {
  patient_ref: DocumentReference;
  tb_code: string;
  weight: number;
  created_at: Date;
}

// Patient Timeline interface
export interface PatientTimeline {
  patient_ref: DocumentReference;
  tb_code: string;
  info: string;
  created_at: Date;
}

// TB Notification Form interface
export interface TbNotificationForm {
  patient_ref: DocumentReference;
  tb_code: string;
  date_reported: Date;
  reporting_unit: string;
  province: string;
  city: string;
  classification:
    | "new"
    | "relapse"
    | "treatment_after_failure"
    | "treatment_after_lost_to_follow_up"
    | "transfer_in"
    | "other";
  type_of_tb: "pulmonary" | "extrapulmonary";
  method_of_diagnosis: string;
  hiv_status: "Positive" | "Negative" | "Unknown";
  remarks?: string;
  reported_by: DocumentReference;
  created_at?: Date;
}

// TB Case History interface
export interface TbCaseHistory {
  id: string;
  patient_id: string;
  case_type: "pulmonary" | "extra_pulmonary";
  diagnosis_date: Date;
  treatment_outcome:
    | "cured"
    | "completed"
    | "died"
    | "failed"
    | "lost_to_follow_up"
    | "not_evaluated";
  created_at?: Date;
  updated_at?: Date;
}

// Treatment Progress interface
export interface TreatmentProgress {
  patient_ref: DocumentReference;
  tb_code: string;
  current_phase: string;
  total_expected_duration: number;
  days_completed: number;
  adherence_rate: number;
  weight_gain: number;
  lab_conversion: boolean;
  recovery_percentage: number;
  last_updated: Date;
}

// Patient form data schema with password
export const patientFormSchema = z
  .object({
    first_name: z.string().min(1, "First name is required"),
    middle_name: z.string().optional(),
    last_name: z.string().min(1, "Last name is required"),
    suffix: z.string().optional(),
    sex: z.enum(["male", "female", "other"]),
    birth_date: z.date(),
    email_address: z.string().email("Invalid email address"),
    contact_number: z
      .string()
      .min(1, "Contact number is required")
      .max(11, "Contact number must not exceed 11 characters"),
    house_no: z.string().min(1, "House number is required"),
    street: z.string().min(1, "Street is required"),
    barangay: z.string().min(1, "Barangay is required"),
    city: z.string().min(1, "City is required"),
    province: z.string().min(1, "Province is required"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .optional(),
    confirm_password: z.string().optional(),
    user_type: z.enum(["admin", "healthcare_worker", "patient"]).optional(),
    patient_type: z.enum(["new", "returning", "referred"]).optional(),
    experience: z.number().optional(),
    streak: z.number().optional(),
    rank_ref: z
      .custom<DocumentReference>((val) => val instanceof DocumentReference)
      .nullable()
      .optional(),
  })
  .refine(
    (data) => {
      if (data.password && data.confirm_password) {
        return data.password === data.confirm_password;
      }
      return true;
    },
    {
      message: "Passwords don't match",
      path: ["confirm_password"],
    }
  );

// Patient form schema for auto-generated passwords (no password fields required)
export const patientFormSchemaAutoPassword = z.object({
  first_name: z.string().min(1, "First name is required").refine(validateName, {
    message:
      "First name must contain only letters, spaces, hyphens, apostrophes, and periods (2-50 characters)",
  }),
  middle_name: z
    .string()
    .optional()
    .refine(
      (val) => {
        if (!val || val.trim() === "") return true; // Optional field
        return validateName(val);
      },
      {
        message:
          "Middle name must contain only letters, spaces, hyphens, apostrophes, and periods (2-50 characters)",
      }
    ),
  last_name: z.string().min(1, "Last name is required").refine(validateName, {
    message:
      "Last name must contain only letters, spaces, hyphens, apostrophes, and periods (2-50 characters)",
  }),
  suffix: z.string().optional(),
  sex: z.enum(["Male", "Female"]),
  birth_date: z.string().refine(
    (date) => {
      if (!date || date.trim() === "") return false;
      const parsedDate = new Date(date);
      if (isNaN(parsedDate.getTime())) return false;
      // Check if birth date is in the future
      if (parsedDate > new Date()) return false;
      // Check if birth date is reasonable (not more than 150 years ago)
      const minDate = new Date();
      minDate.setFullYear(minDate.getFullYear() - 150);
      if (parsedDate < minDate) return false;
      return true;
    },
    {
      message: "Please enter a valid birth date that is not in the future",
    }
  ),
  email_address: z
    .string()
    .email("Invalid email address")
    .min(5, "Email address is too short")
    .max(254, "Email address is too long")
    .refine(
      (email) => {
        // Additional email validation
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        return emailRegex.test(email);
      },
      {
        message: "Please enter a valid email address",
      }
    ),
  contact_number: z
    .string()
    .min(1, "Contact number is required")
    .max(11, "Contact number must not exceed 11 characters"),
  // Password fields are auto-generated, so they're included in the form but not required for validation
  password: z.string().optional(),
  confirm_password: z.string().optional(),
  house_no: z
    .string()
    .min(1, "House number is required")
    .refine(
      (val) => {
        return (
          /^[a-zA-Z0-9\s\-#.]+$/.test(val.trim()) && val.trim().length <= 20
        );
      },
      {
        message:
          "House number can only contain letters, numbers, spaces, hyphens, hash, and periods (max 20 characters)",
      }
    ),
  street: z
    .string()
    .min(1, "Street is required")
    .refine(
      (val) => {
        return (
          /^[a-zA-ZÀ-ÿĀ-žА-я0-9\s\-'.#]+$/.test(val.trim()) &&
          val.trim().length >= 2 &&
          val.trim().length <= 100
        );
      },
      {
        message:
          "Street must contain only letters, numbers, spaces, and common punctuation (2-100 characters)",
      }
    ),
  barangay: z.string().min(1, "Barangay is required"),
  city: z.string().min(1, "City is required"),
  province: z.string().min(1, "Province is required"),
  user_type: z.enum(["admin", "healthcare_worker", "patient"]),
  agree_to_privacy_policy_and_terms: z.boolean().refine((val) => val === true, {
    message:
      "You must agree to the Privacy Policy and Terms & Conditions to proceed",
  }),
});

// Export PatientFormData type
export type PatientFormData = z.infer<typeof patientFormSchema>;
export type PatientFormAutoPasswordData = z.infer<
  typeof patientFormSchemaAutoPassword
>;

// Patient with User interface
export interface PatientWithUser extends Patient {
  user: User;
}
