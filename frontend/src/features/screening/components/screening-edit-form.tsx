import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/hooks/use-auth";
import { ScreeningRecord } from "../screening-service";
import { useEffect } from "react";
import { doc, DocumentData, DocumentReference } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skull, AlertTriangle } from "lucide-react";

const screeningFormSchema = z.object({
  tb_code: z.string().min(1, "TB Code is required"),
  has_cough: z.boolean().default(false),
  has_unexplained_fever: z.boolean().default(false),
  has_unexplained_weightloss: z.boolean().default(false),
  has_nightsweats: z.boolean().default(false),
  additional_info: z.string().default(""),
  tb_classification: z.string().optional(),
  is_presumptive_tb: z.boolean().optional(),
});

type ScreeningFormValues = z.infer<typeof screeningFormSchema>;

interface PatientData extends DocumentData {
  id: string;
  user_ref?: DocumentReference;
  tb_code?: string;
  [key: string]: any;
}

interface ScreeningEditFormProps {
  screeningId: string;
  initialData: any;
  onSubmit: (
    screeningId: string,
    data: Partial<Omit<ScreeningRecord, "created_at" | "updated_at">>
  ) => void;
  isSubmitting?: boolean;
  patient: PatientData | null;
  isPatientDeceased?: boolean;
}

export function ScreeningEditForm({
  screeningId,
  initialData,
  onSubmit,
  isSubmitting,
  patient,
  isPatientDeceased = false,
}: ScreeningEditFormProps) {
  const { user } = useAuth();

  // Calculate presumptive TB status based on symptoms
  const isPresumptiveTB =
    initialData?.has_cough ||
    initialData?.has_unexplained_fever ||
    initialData?.has_unexplained_weightloss ||
    initialData?.has_nightsweats ||
    false;

  const form = useForm<ScreeningFormValues>({
    resolver: zodResolver(screeningFormSchema),
    defaultValues: {
      tb_code: initialData?.tb_code || "",
      has_cough: initialData?.has_cough || false,
      has_unexplained_fever: initialData?.has_unexplained_fever || false,
      has_unexplained_weightloss:
        initialData?.has_unexplained_weightloss || false,
      has_nightsweats: initialData?.has_nightsweats || false,
      additional_info: initialData?.additional_info || "",
      tb_classification:
        initialData?.tb_classification || "Needs Further Evaluation",
      is_presumptive_tb: initialData?.is_presumptive_tb || isPresumptiveTB,
    },
  });

  // Update form when initialData changes
  useEffect(() => {
    if (initialData) {
      form.reset({
        tb_code: initialData.tb_code || "",
        has_cough: initialData.has_cough || false,
        has_unexplained_fever: initialData.has_unexplained_fever || false,
        has_unexplained_weightloss:
          initialData.has_unexplained_weightloss || false,
        has_nightsweats: initialData.has_nightsweats || false,
        additional_info: initialData.additional_info || "",
        tb_classification:
          initialData.tb_classification || "Needs Further Evaluation",
        is_presumptive_tb: initialData.is_presumptive_tb || isPresumptiveTB,
      });
    }
  }, [initialData, form, isPresumptiveTB]);

  const handleSubmit = (data: ScreeningFormValues) => {
    if (!user || !patient) return;

    // Ensure we have a valid user ID
    if (!user.uid) {
      console.error("User ID is undefined");
      return;
    }

    // Check if any symptom is checked to determine presumptive TB status
    const hasSymptoms =
      data.has_cough ||
      data.has_unexplained_fever ||
      data.has_unexplained_weightloss ||
      data.has_nightsweats;

    // Determine TB classification based on symptoms
    const tbClassification = hasSymptoms
      ? "Presumptive TB"
      : "Needs Further Evaluation";

    onSubmit(screeningId, {
      has_cough: data.has_cough,
      has_unexplained_fever: data.has_unexplained_fever,
      has_unexplained_weightloss: data.has_unexplained_weightloss,
      has_nightsweats: data.has_nightsweats,
      additional_info: data.additional_info || "",
      tb_classification: tbClassification,
      is_presumptive_tb: hasSymptoms,
      // We don't update patient_ref, tb_code, or healthcare_worker_ref as they should remain the same
    });
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-8">
        {isPatientDeceased && (
          <Alert variant="destructive" className="mt-4">
            <Skull className="h-5 w-5" />
            <AlertTitle>Patient Deceased</AlertTitle>
            <AlertDescription>
              This patient is marked as deceased. The screening form is
              read-only and cannot be submitted.
            </AlertDescription>
          </Alert>
        )}
        <FormField
          control={form.control}
          name="tb_code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>TB Code</FormLabel>
              <FormControl>
                <Input
                  placeholder="Enter TB Code"
                  {...field}
                  disabled={true} // TB Code is always disabled in edit form
                />
              </FormControl>
              <FormDescription>
                The unique identifier for the TB case (cannot be changed)
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="space-y-4">
          <FormLabel>Symptoms</FormLabel>
          <FormField
            control={form.control}
            name="has_cough"
            render={({ field }) => (
              <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={isPatientDeceased || isSubmitting}
                  />
                </FormControl>
                <div className="space-y-1 leading-none">
                  <FormLabel>Cough</FormLabel>
                </div>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="has_unexplained_fever"
            render={({ field }) => (
              <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={isPatientDeceased || isSubmitting}
                  />
                </FormControl>
                <div className="space-y-1 leading-none">
                  <FormLabel>Unexplained Fever</FormLabel>
                </div>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="has_unexplained_weightloss"
            render={({ field }) => (
              <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={isPatientDeceased || isSubmitting}
                  />
                </FormControl>
                <div className="space-y-1 leading-none">
                  <FormLabel>Weight Loss</FormLabel>
                </div>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="has_nightsweats"
            render={({ field }) => (
              <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={isPatientDeceased || isSubmitting}
                  />
                </FormControl>
                <div className="space-y-1 leading-none">
                  <FormLabel>Night Sweats</FormLabel>
                </div>
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="additional_info"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Additional Information</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Enter any other relevant information or observations"
                  className="resize-none"
                  {...field}
                  disabled={isPatientDeceased || isSubmitting}
                />
              </FormControl>
              <FormDescription>
                Include any other symptoms, contact history, or relevant medical
                conditions.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" disabled={isPatientDeceased || isSubmitting}>
          {isSubmitting ? "Submitting..." : "Update Screening"}
        </Button>
      </form>
    </Form>
  );
}
