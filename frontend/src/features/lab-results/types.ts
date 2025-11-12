import { DocumentReference, Timestamp } from "firebase/firestore";
import { LabResult, LabTestType } from "./lab-results-service";

export interface LabResultWithId
  extends Omit<LabResult, "created_at" | "updated_at"> {
  id: string;
  created_at?: Timestamp;
  updated_at?: Timestamp;
  patient_name?: string;
  tested_by_name?: string;
  tested_by: string;
}
