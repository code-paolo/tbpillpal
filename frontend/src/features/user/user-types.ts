import { z } from "zod";
import { Timestamp, DocumentReference } from "firebase/firestore";

export const USER_TYPES = ["admin", "healthcare_worker", "patient"] as const;
export type UserType = (typeof USER_TYPES)[number];

// Base User Schema for Firestore document data (excluding auth-specific fields like password)
export const userSchema = z.object({
  first_name: z.string().min(1, "First name is required"),
  middle_name: z.string().optional(),
  last_name: z.string().min(1, "Last name is required"),
  suffix: z.string().optional(),
  sex: z.enum(["male", "female", "other"]).optional(), // Adjust as needed
  birth_date: z.date().or(z.custom<Timestamp>()).optional(), // Stored as Firestore Timestamp or JS Date
  email_address: z.string().email("Invalid email address"),
  contact_number: z.string().optional(),
  house_no: z.string().optional(),
  street: z.string().optional(),
  barangay: z.string().optional(),
  city: z.string().optional(),
  province: z.string().optional(),
  user_type: z.enum(USER_TYPES),
  created_at: z.custom<Timestamp>().optional(),
  updated_at: z.custom<Timestamp>().optional(),
  // Specific fields for related collections (can be expanded)
  facility_ref: z.custom<DocumentReference>().optional(), // For healthcare_worker
});

export type User = z.infer<typeof userSchema> & { id: string };

// Schema for the user creation form, including password for Firebase Auth
export const userFormSchema = userSchema.extend({
  password: z.string().min(6, "Password must be at least 6 characters"),
  // Patient-specific fields (optional for non-patient users)
  streak: z.number().optional(),
  experience: z.number().optional(),
});

export type UserFormData = z.infer<typeof userFormSchema>;

// Schema for user update (password is optional and handled separately if changed)
export const userUpdateSchema = userSchema.omit({ email_address: true }); // Email typically not changed or handled with re-auth
export type UserUpdateData = z.infer<typeof userUpdateSchema>;
