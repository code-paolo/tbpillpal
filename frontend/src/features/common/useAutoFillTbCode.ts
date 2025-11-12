import { useEffect } from "react";
import { UseFormReturn } from "react-hook-form";

/**
 * useAutoFillTbCode
 * Auto-fills and disables the tb_code field based on selected patient data and treatment status.
 *
 * @param form - The useForm instance from react-hook-form
 * @param patient - The patient object (must contain tb_code)
 * @param treatmentCompleted - Whether the treatment is completed (optional)
 * @param fieldName - The name of the tb_code field (default: "tb_code")
 */
export function useAutoFillTbCode<T extends Record<string, any>>({
  form,
  patient,
  treatmentCompleted = false,
  fieldName = "tb_code",
}: {
  form: UseFormReturn<T>;
  patient: { tb_code?: string } | null | undefined;
  treatmentCompleted?: boolean;
  fieldName?: keyof T & string;
}) {
  useEffect(() => {
    if (patient && patient.tb_code) {
      form.setValue(fieldName as any, patient.tb_code as any);
      // Optionally disable the field if treatment is not completed
      if (!treatmentCompleted) {
        form.register(fieldName as any, { disabled: true });
      } else {
        form.register(fieldName as any, { disabled: false });
      }
    }
  }, [patient, treatmentCompleted, fieldName, form]);
}
