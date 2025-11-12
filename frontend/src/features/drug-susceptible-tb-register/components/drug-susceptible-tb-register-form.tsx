import React, { useState, useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";
import { Loader2, Save, CheckCircle, AlertCircle } from "lucide-react";
import { useSearchParams } from "react-router-dom";

// Import form sections
import { DemographicsSection } from "./form-sections/demographics-section";
import { ReferralClassificationSection } from "./form-sections/referral-classification-section";
import { LaboratoryTestsSection } from "./form-sections/laboratory-tests-section";
import { TreatmentDetailsSection } from "./form-sections/treatment-details-section";
import { TreatmentOutcomeSection } from "./form-sections/treatment-outcome-section";
import { RemarksSection } from "./form-sections/remarks-section";
import { NotificationSection } from "./form-sections/notification-section";
import { ContactsSection } from "./form-sections/contacts-section";
import { HealthStatusSection } from "./form-sections/health-status-section";

// Import schema and types
import {
  drugSusceptibleTbRegisterSchema,
  DrugSusceptibleTbRegisterData,
  defaultDrugSusceptibleTbRegisterValues,
} from "../drug-susceptible-tb-register-schema";

// Import service
import { tbRegisterService } from "../services/tb-register-service";
import { Input } from "@/components/ui/input";

// Create a custom tooltip component
export function Tooltip({
  children,
  content,
}: {
  children: React.ReactNode;
  content: string;
}) {
  return (
    <div className="relative group">
      {children}
      <div
        className="absolute z-10 invisible group-hover:visible bg-gray-800 text-white p-2 rounded shadow-lg 
                    text-xs max-w-xs opacity-0 group-hover:opacity-100 transition-opacity duration-300 
                    bottom-full left-1/2 transform -translate-x-1/2 mb-2"
      >
        {content}
        <div
          className="absolute bottom-0 left-1/2 transform -translate-x-1/2 translate-y-1/2 rotate-45 
                      w-2 h-2 bg-gray-800"
        ></div>
      </div>
    </div>
  );
}

export function DrugSusceptibleTbRegisterForm() {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formSubmitted, setFormSubmitted] = useState(false);
  const [latestEntryId, setLatestEntryId] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const [isAutofilling, setIsAutofilling] = useState(false);
  const [autoFillAlert, setAutoFillAlert] = useState<{
    type: "success" | "error" | "warning";
    message: string;
  } | null>(null);

  // Initialize form with zod resolver
  const form = useForm<DrugSusceptibleTbRegisterData>({
    resolver: zodResolver(drugSusceptibleTbRegisterSchema),
    defaultValues: defaultDrugSusceptibleTbRegisterValues,
  });

  // Add this useEffect hook before onSubmit to handle auto-filling
  useEffect(() => {
    const autoFillForm = async () => {
      const patientId = searchParams.get("patientId");
      const tbCode = searchParams.get("tbCode");
      const fromGeneXpert = searchParams.get("fromGeneXpert") === "true";

      if (patientId && tbCode && fromGeneXpert) {
        try {
          setIsAutofilling(true);
          setAutoFillAlert({
            type: "warning",
            message: "Auto-filling form from GeneXpert result...",
          });

          // Call the new service method to prepopulate data
          const prepopulatedData =
            await tbRegisterService.prepopulateFromScreeningAndLabResults(
              patientId,
              tbCode
            );

          // Check if this is a drug-resistant case that needs referral
          if (prepopulatedData.classification?.drug_resistance === "DR-TB") {
            setAutoFillAlert({
              type: "warning",
              message:
                "DRUG-RESISTANT TB DETECTED! This patient should be referred to a DR-TB treatment facility.",
            });
          } else {
            setAutoFillAlert({
              type: "success",
              message:
                "Form auto-filled from GeneXpert result. Please review and complete remaining fields.",
            });
          }

          // Reset the form with prepopulated values
          form.reset({
            ...defaultDrugSusceptibleTbRegisterValues,
            ...prepopulatedData,
          });
        } catch (error) {
          console.error("Error auto-filling form:", error);
          setAutoFillAlert({
            type: "error",
            message: "Failed to auto-fill form. Please enter data manually.",
          });
        } finally {
          setIsAutofilling(false);
        }
      }
    };

    autoFillForm();
  }, [searchParams]);

  // Handle form submission
  const onSubmit = async (data: DrugSusceptibleTbRegisterData) => {
    try {
      setIsSubmitting(true);
      console.log("Form Data:", data);

      // Submit to Firebase using the service
      const entryId = await tbRegisterService.createTbRegister(data);
      setLatestEntryId(entryId);

      // Success
      setFormSubmitted(true);
      toast({
        title: "Form submitted successfully",
        description:
          "The TB Register Form has been submitted to the DOH database.",
      });

      // Reset form after 2 seconds (in a real app, you might redirect)
      setTimeout(() => {
        form.reset(defaultDrugSusceptibleTbRegisterValues);
        setFormSubmitted(false);
      }, 2000);
    } catch (error) {
      console.error("Form submission error:", error);
      toast({
        title: "Submission failed",
        description:
          "Please try again or contact support. Check console for details.",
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
            Form Submitted Successfully
          </h2>
          <p className="text-gray-600">
            The Drug-Susceptible TB Register Form has been submitted to the DOH
            database.
          </p>
          {latestEntryId && (
            <p className="mt-2 text-sm text-gray-500">
              Reference ID: {latestEntryId}
            </p>
          )}
        </div>
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 p-6">
          {/* Primary Information Section */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 p-4 bg-gray-50 rounded-lg">
            <div className="col-span-full">
              <h2 className="text-lg font-semibold mb-2">TB Register Entry</h2>
              <p className="text-gray-500 text-sm mb-4">
                Primary identification and registration information
              </p>
            </div>

            {/* TB Case Number */}
            <FormField
              control={form.control}
              name="tb_case_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center">
                    TB Case Number
                    <Tooltip content="Unique identifier assigned to this TB case. Format follows DOH guidelines.">
                      <span className="ml-1 text-gray-400 text-xs">(?)</span>
                    </Tooltip>
                  </FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., TB-2023-12345" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Date of Screening */}
            <FormField
              control={form.control}
              name="screening_date"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel className="flex items-center">
                    Date of Screening
                    <Tooltip content="Date when the patient was initially screened for TB.">
                      <span className="ml-1 text-gray-400 text-xs">(?)</span>
                    </Tooltip>
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="date"
                      {...field}
                      value={
                        field.value
                          ? new Date(field.value).toISOString().slice(0, 10)
                          : ""
                      }
                      onChange={(e) =>
                        field.onChange(
                          e.target.value ? new Date(e.target.value) : null
                        )
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Date of Notification */}
            <FormField
              control={form.control}
              name="notification_date"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel className="flex items-center">
                    Date of Notification
                    <Tooltip content="Date when the TB case was officially notified to the health system.">
                      <span className="ml-1 text-gray-400 text-xs">(?)</span>
                    </Tooltip>
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="date"
                      {...field}
                      value={
                        field.value
                          ? new Date(field.value).toISOString().slice(0, 10)
                          : ""
                      }
                      onChange={(e) =>
                        field.onChange(
                          e.target.value ? new Date(e.target.value) : null
                        )
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {/* Demographics Section */}
          <DemographicsSection />
          <Separator />

          {/* Notification Section */}
          <NotificationSection />
          <Separator />

          {/* Referral & Classification Section */}
          <ReferralClassificationSection />
          <Separator />

          {/* Laboratory Tests Section */}
          <LaboratoryTestsSection />
          <Separator />

          {/* Health Status Section */}
          <HealthStatusSection />
          <Separator />

          {/* Treatment Details Section */}
          <TreatmentDetailsSection />
          <Separator />

          {/* Contacts Section */}
          <ContactsSection />
          <Separator />

          {/* Treatment Outcome Section */}
          <TreatmentOutcomeSection />
          <Separator />

          {/* Remarks Section */}
          <RemarksSection />

          {/* Form Actions */}
          <div className="flex flex-col md:flex-row gap-4 pt-6">
            <Button
              type="submit"
              className="flex-1 md:flex-none md:w-auto"
              disabled={isSubmitting}
              size="lg"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  Submit Form
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              className="flex-1 md:flex-none md:w-auto"
              disabled={isSubmitting}
              onClick={() => form.reset(defaultDrugSusceptibleTbRegisterValues)}
              size="lg"
            >
              Reset Form
            </Button>
          </div>

          {/* Auto-fill alert */}
          {autoFillAlert && (
            <div
              className={`mb-6 p-4 border rounded-md ${
                autoFillAlert.type === "success"
                  ? "bg-green-50 border-green-200 text-green-800"
                  : autoFillAlert.type === "warning"
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-red-50 border-red-200 text-red-800"
              }`}
            >
              <div className="flex items-center">
                <AlertCircle className="h-5 w-5 mr-2" />
                <p className="font-medium">{autoFillAlert.message}</p>
              </div>
              {autoFillAlert.type === "warning" &&
                autoFillAlert.message.includes("DRUG-RESISTANT") && (
                  <div className="mt-2 p-2 bg-amber-100 rounded text-sm">
                    <p className="font-bold">
                      IMPORTANT: This patient has rifampicin-resistant TB and
                      requires:
                    </p>
                    <ul className="list-disc ml-5 mt-1">
                      <li>
                        Immediate referral to a specialized DR-TB treatment
                        facility
                      </li>
                      <li>
                        Follow-up to ensure patient reaches the referral
                        facility
                      </li>
                      <li>Contact investigation for all household members</li>
                    </ul>
                  </div>
                )}
            </div>
          )}
        </form>
      </Form>
    </div>
  );
}
