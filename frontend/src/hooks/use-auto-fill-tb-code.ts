import { useEffect } from "react";
import { UseFormReturn } from "react-hook-form";

/**
 * Custom hook to auto-fill and disable the tb_code field based on patient data
 * @param form The form instance from react-hook-form
 * @param patient The patient object containing tb_code
 */
export function useAutoFillTbCode(
  form: UseFormReturn<any>,
  patient: any | null | undefined
) {
  useEffect(() => {
    if (patient && patient.tb_code) {
      // Set the tb_code field value
      form.setValue("tb_code", patient.tb_code);
      
      // Make the field read-only
      const tbCodeField = form.getValues("tb_code");
      if (tbCodeField) {
        const tbCodeInput = document.querySelector('input[name="tb_code"]');
        if (tbCodeInput) {
          (tbCodeInput as HTMLInputElement).readOnly = true;
        }
      }
    }
  }, [form, patient]);
}
