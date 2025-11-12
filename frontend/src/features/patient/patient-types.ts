import { DocumentReference, Timestamp } from "firebase/firestore";

export interface Patient {
  id: string;
  first_name: string;
  last_name: string;
  middle_name?: string;
  tb_code: string; // Unique code for tracking TB patient flow
  patient_type: string; // enum: new, returning, referred
  sex: string;
  birth_date: Timestamp | Date | null;
  house_no?: string;
  street?: string;
  barangay: string;
  city: string;
  province: string;
  contact_number: string;
  email_address: string; // Should be unique if used for login
  user_ref: DocumentReference | string | null; // Reference to user document

  // Fields from database.mdc & for rank system
  rank_ref?: DocumentReference | string | null; // Reference to rank document
  experience?: number; // Used to determine rank
  status?: string; // enum: active, inactive, completed_treatment, lost_to_follow_up, transferred_out, deceased
  date_of_death?: Timestamp | Date | null; // Nullable, only set if status is deceased
  streak?: number;

  created_at: Timestamp | Date | null;
  updated_at: Timestamp | Date | null;
}

export const PatientStatusEnum = [
  "active",
  "inactive",
  "completed_treatment",
  "lost_to_follow_up",
  "transferred_out",
  "deceased",
] as const;

export type PatientStatus = (typeof PatientStatusEnum)[number];

export type PatientFormData = Omit<
  Patient,
  "id" | "created_at" | "updated_at" | "user_ref" | "rank_ref"
> & {
  // user_ref might be set separately or derived
  // rank_ref is usually managed by the system (experience triggers)
  // If directly assigning, it would be different
  birth_date_str?: string; // For form input if needed
  user_id?: string; // If linking by ID in form
};

export interface PatientCardProps {
  patient: Patient;
}
