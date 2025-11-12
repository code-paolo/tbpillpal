import React, { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SignaturePad } from "@/components/ui/signature-pad";
import { patientTimelineService } from "@/features/patient-timeline/patient-timeline-service";
import { doc, collection, addDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";

// Define schema for form validation
const patientConsentSchema = z.object({
  patient_name: z.string().min(1, "Patient name is required"),
  date: z.string().min(1, "Date is required"),
  patient_signature: z.string().min(1, "Patient signature is required"),
  parent_signature: z.string().optional(),
  parent_date: z.string().optional(),
});

export type PatientConsentFormData = z.infer<typeof patientConsentSchema>;

interface PatientConsentFormProps {
  patientId: string;
  tbCode: string;
  patientName: string;
  isMinor?: boolean;
  onSubmitted?: () => void;
}

export function PatientConsentForm({
  patientId,
  tbCode,
  patientName,
  isMinor = false,
  onSubmitted,
}: PatientConsentFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize form with defaults
  const form = useForm<PatientConsentFormData>({
    resolver: zodResolver(patientConsentSchema),
    defaultValues: {
      patient_name: patientName || "",
      date: new Date().toISOString().split("T")[0],
      patient_signature: "",
      parent_signature: "",
      parent_date: new Date().toISOString().split("T")[0],
    },
  });

  const onSubmit = async (data: PatientConsentFormData) => {
    try {
      setIsSubmitting(true);

      // Create a reference to the patient document
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      // Save the consent form data to the patient_consents collection
      const consentCollection = collection(db, "patient_consents");
      await addDoc(consentCollection, {
        patient_ref: patientRef,
        tb_code: tbCode,
        patient_name: data.patient_name,
        date: new Date(data.date),
        patient_signature: data.patient_signature,
        parent_signature: data.parent_signature || null,
        parent_date: data.parent_date ? new Date(data.parent_date) : null,
        is_minor: isMinor,
        created_at: serverTimestamp(),
      });

      // Log to patient timeline
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: tbCode,
        info: "Patient consent form completed and signed.",
      });

      setIsSubmitting(false);
      if (onSubmitted) onSubmitted();
    } catch (error) {
      console.error("Error submitting consent form:", error);
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Patient Consent</CardTitle>
        <CardDescription>
          Please review and sign the consent form below
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-4">
              <div className="border rounded-md p-4 bg-muted/30">
                <p className="text-sm">
                  I,{" "}
                  <span className="font-semibold">
                    {form.watch("patient_name")}
                  </span>
                  , understand that the Department of Health-National TB Control
                  (NTP) is required to collect information regarding my health,
                  treatment, and location for the purpose of proper clinical
                  management. I hereby authorize the NTP to share my information
                  with other health agencies in order to ensure my continuous
                  care. It has been explained to me that all information
                  provided will be treated confidentiality, and may be stored
                  and transmitted in both paper and electronic form.
                </p>
              </div>

              <FormField
                control={form.control}
                name="patient_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Patient's Full Name</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="patient_signature"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <SignaturePad
                          value={field.value}
                          onChange={field.onChange}
                          label="Patient's Signature over Printed Name"
                          width={400}
                          height={150}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {isMinor && (
                <>
                  <div className="mt-8 border-t pt-4">
                    <h3 className="text-md font-semibold mb-4">
                      Parent/Guardian Signature (required for minors)
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="parent_signature"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <SignaturePad
                                value={field.value}
                                onChange={field.onChange}
                                label="Parent's Signature over Printed Name"
                                width={400}
                                height={150}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="parent_date"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Date</FormLabel>
                            <FormControl>
                              <Input type="date" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? "Submitting..." : "Submit Consent Form"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
