import { DocumentReference, Timestamp } from "firebase/firestore";

export interface ExtendedReminder {
  id: string;
  patient_ref?: DocumentReference;
  tb_code?: string;
  reminder_type?: string;
  linked_table?: string;
  linked_id?: string;
  due_date?: Timestamp | Date;
  status?: string;
  notes?: string;
  created_at?: Timestamp | Date;
  updated_at?: Timestamp | Date;
  patient_name?: string;
  linkedObject?: any;
  past?: boolean;
  adherence_status?: string;
  medication_name?: string;
  dosage?: string;
  video_url?: string;
  medication_intake_ref?: DocumentReference;
  monthly_checkup_ref?: DocumentReference;
}
