import React, { useState, useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";
import { Loader2, Save, CheckCircle, AlertCircle } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";

// Import form sections
import { HeaderSection } from "./form-sections/header-section";
import { DemographicsSection } from "./form-sections/demographics-section";
import { LaboratorySection } from "./form-sections/laboratory-section";
import { DiagnosisSection } from "./form-sections/diagnosis-section";
import { ClassificationSection } from "./form-sections/classification-section";
import { RegimenOutcomeSection } from "./form-sections/regimen-outcome-section";

// Import schema and types
import {
  tbNotificationFormSchema,
  TbNotificationFormData,
  defaultTbNotificationFormValues,
} from "../tb-notification-schema";

// Import service
import { tbNotificationService } from "../services/tb-notification-service";

interface TbNotificationFormProps {
  initialData?: any;
}

// Set default values for select fields to prevent empty string errors
const ensureSelectFieldValues = (data: any) => {
  if (!data) return defaultTbNotificationFormValues;

  const processed = { ...data };

  // Required select fields with their default values
  const selectDefaults = {
    sex: "M",
    civil_status: "Single",
    notification_reason: "new_diagnosis",
    diagnosis_type: "TB_disease",
    bacteriological_status: "bacteriologically_confirmed",
    drug_resistance_status: "drug_susceptible",
    registration_group: "new",
    anatomical_site: "pulmonary",
    regimen_start: "2HRZE_4HR",
  };

  // Apply defaults for any missing or empty select values
  Object.entries(selectDefaults).forEach(([key, defaultValue]) => {
    if (!processed[key] || processed[key] === "") {
      processed[key] = defaultValue;
    }
  });

  return processed;
};

export function TbNotificationForm({ initialData }: TbNotificationFormProps) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formSubmitted, setFormSubmitted] = useState(false);
  const [searchParams] = useSearchParams();
  const [isAutofilling, setIsAutofilling] = useState(false);
  const [autoFillAlert, setAutoFillAlert] = useState<{
    type: "success" | "error" | "warning";
    message: string;
  } | null>(null);
  const [latestEntryId, setLatestEntryId] = useState<string | null>(null);
  const isEditMode = !!initialData;

  // Process initial data to prevent empty select values
  const processedInitialData = ensureSelectFieldValues(initialData);

  // Initialize form with zod resolver
  const form = useForm<TbNotificationFormData>({
    resolver: zodResolver(tbNotificationFormSchema),
    defaultValues: processedInitialData,
  });

  // When initialData changes, update the form values
  useEffect(() => {
    if (initialData) {
      form.reset(ensureSelectFieldValues(initialData));
    }
  }, [initialData, form]);

  // Auto-fill form if patientId and tbCode are provided in URL and not in edit mode
  useEffect(() => {
    if (isEditMode) return; // Skip auto-fill if in edit mode

    const patientId = searchParams.get("patientId");
    const tbCode = searchParams.get("tbCode");

    if (patientId && tbCode) {
      setIsAutofilling(true);
      setAutoFillAlert({
        type: "warning",
        message: "Auto-filling notification form from patient data...",
      });

      const prefillForm = async () => {
        try {
          // Call the service to get prefilled data
          const prefillData =
            await tbNotificationService.prefillFromPatientData(
              patientId,
              tbCode
            );

          if (Object.keys(prefillData).length > 0) {
            // Reset the form with prefilled values, carefully handling Date objects
            const combinedData = {
              ...defaultTbNotificationFormValues,
              ...prefillData,
            };

            // Apply defaults for select fields
            const processedData = ensureSelectFieldValues(combinedData);

            // Convert date string fields to actual Date objects if they're strings
            [
              "diagnosis_date",
              "treatment_start_date",
              "date_reported",
              "date_of_birth",
            ].forEach((field) => {
              if (typeof processedData[field] === "string") {
                processedData[field] = new Date(processedData[field]);
              }
            });

            form.reset(processedData as any);

            setAutoFillAlert({
              type: "success",
              message:
                "Form auto-filled from patient data. Please review and complete remaining fields.",
            });
          } else {
            setAutoFillAlert({
              type: "warning",
              message:
                "Limited patient data available. Please fill in the form manually.",
            });
          }
        } catch (error) {
          console.error("Error pre-filling form:", error);
          setAutoFillAlert({
            type: "error",
            message:
              "Failed to retrieve patient data. Please fill the form manually.",
          });
        } finally {
          setIsAutofilling(false);
        }
      };

      prefillForm();
    }
  }, [searchParams, form, isEditMode]);

  // Handle form submission
  const onSubmit = async (data: TbNotificationFormData) => {
    try {
      setIsSubmitting(true);
      console.log("Form Data:", data);

      let notificationId;

      if (isEditMode && initialData?.id) {
        // Update existing notification
        await tbNotificationService.updateTbNotification(initialData.id, data);
        notificationId = initialData.id;
        toast({
          title: "Form updated successfully",
          description: "The TB notification has been updated.",
        });
      } else {
        // Create new notification
        // Get URL parameters
        const patientId = searchParams.get("patientId");
        const tbCode = searchParams.get("tbCode");

        // In a real app, get the healthcare worker ID from auth context
        const healthcareWorkerId = "sample-healthcare-worker-id";

        // Submit to Firebase using the service
        notificationId = await tbNotificationService.createTbNotification(
          data,
          healthcareWorkerId,
          patientId || undefined,
          tbCode || undefined
        );

        toast({
          title: "Form submitted successfully",
          description: "The TB notification has been submitted to the NTP.",
        });
      }

      setLatestEntryId(notificationId);

      // Success
      setFormSubmitted(true);

      // Reset form after 2 seconds (in a real app, you might redirect)
      setTimeout(() => {
        if (!isEditMode) {
          form.reset(ensureSelectFieldValues(defaultTbNotificationFormValues));
        }
        setFormSubmitted(false);
      }, 2000);
    } catch (error) {
      console.error("Form submission error:", error);
      toast({
        title: "Submission failed",
        description: "Please try again or contact support.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative">
      {/* Success overlay */}
      {formSubmitted && (
        <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-10 flex flex-col items-center justify-center">
          <CheckCircle className="h-16 w-16 text-green-500 mb-4" />
          <h2 className="text-xl font-semibold text-center mb-2">
            {isEditMode
              ? "Form Updated Successfully"
              : "Form Submitted Successfully"}
          </h2>
          <p className="text-gray-600">
            {isEditMode
              ? "The TB notification has been updated."
              : "The TB notification has been submitted to the NTP."}
          </p>
          {latestEntryId && (
            <p className="mt-2 text-sm text-gray-500">
              Reference ID: {latestEntryId}
            </p>
          )}
        </div>
      )}

      {/* Auto-fill alert */}
      {autoFillAlert && (
        <Alert
          className={`mb-6 ${
            autoFillAlert.type === "success"
              ? "bg-green-50 border-green-200 text-green-800"
              : autoFillAlert.type === "warning"
              ? "bg-amber-50 border-amber-200 text-amber-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <AlertCircle className="h-4 w-4" />
          <AlertTitle className="ml-2">
            {autoFillAlert.type === "success"
              ? "Data Retrieved"
              : autoFillAlert.type === "warning"
              ? "In Progress"
              : "Error"}
          </AlertTitle>
          <AlertDescription className="ml-2">
            {autoFillAlert.message}
          </AlertDescription>
        </Alert>
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 p-6">
          {/* Header Section */}
          <HeaderSection />
          <Separator />

          {/* Demographics Section */}
          <DemographicsSection />
          <Separator />

          {/* Laboratory Tests Section */}
          <LaboratorySection />
          <Separator />

          {/* Diagnosis Section */}
          <DiagnosisSection />
          <Separator />

          {/* Classification Section */}
          <ClassificationSection />
          <Separator />

          {/* Regimen & Outcome Section */}
          <RegimenOutcomeSection />

          {/* Form Actions */}
          <div className="flex flex-col md:flex-row gap-4 pt-6">
            <Button
              type="submit"
              className="flex-1 md:flex-none md:w-auto"
              disabled={isSubmitting || isAutofilling}
              size="lg"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {isEditMode ? "Updating..." : "Submitting..."}
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  {isEditMode ? "Update Form" : "Submit Form"}
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              className="flex-1 md:flex-none md:w-auto"
              disabled={isSubmitting || isAutofilling}
              onClick={() =>
                form.reset(
                  ensureSelectFieldValues(
                    isEditMode ? initialData : defaultTbNotificationFormValues
                  )
                )
              }
              size="lg"
            >
              Reset Form
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
