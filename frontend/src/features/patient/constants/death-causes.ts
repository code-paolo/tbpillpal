import { CustomComboboxOption } from "@/components/ui/custom-combobox";

export const DEATH_CAUSES: CustomComboboxOption[] = [
  { value: "tb-related", label: "TB Related Complications" },
  { value: "tb-hiv", label: "TB and HIV Co-infection" },
  { value: "drug-resistant", label: "Drug-Resistant TB Complications" },
  { value: "treatment-side-effects", label: "Treatment Side Effects" },
  { value: "other-medical", label: "Other Medical Condition" },
  { value: "non-medical", label: "Non-Medical Cause" },
  { value: "unknown", label: "Unknown" },
];

export const DEATH_PROOF_TYPES: CustomComboboxOption[] = [
  { value: "death-certificate", label: "Death Certificate" },
  { value: "autopsy-report", label: "Autopsy Report" },
  { value: "medical-examiner", label: "Medical Examiner Report" },
  { value: "hospital-record", label: "Hospital Record" },
  { value: "physician-statement", label: "Physician Statement" },
];
