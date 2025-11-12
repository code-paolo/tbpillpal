import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { PresumptiveTbMasterlistEntry } from "../services/presumptive-tb-masterlist-service";

// Form schema using zod
const formSchema = z.object({
  // Patient Information
  patient_name: z.string().min(2, { message: "Patient name is required" }),
  age: z.number().min(0).max(120),
  sex: z.string().min(1, { message: "Sex is required" }),
  address: z.string().min(1, { message: "Address is required" }),
  contact_number: z.string().optional(),

  // Screening Information
  screening_date: z.date(),
  symptoms: z.object({
    cough: z.boolean().default(false),
    cough_duration_weeks: z.number().optional(),
    fever: z.boolean().default(false),
    weight_loss: z.boolean().default(false),
    night_sweats: z.boolean().default(false),
    tb_contact: z.boolean().default(false),
    other: z.string().optional(),
  }),

  // Referral Information
  referral_source: z.string().optional(),

  // Diagnostic Information
  chest_xray_done: z.boolean().default(false),
  chest_xray_result: z.string().optional(),
  chest_xray_date: z.date().optional().nullable(),

  genexpert_done: z.boolean().default(false),
  genexpert_result: z.string().optional(),
  genexpert_date: z.date().optional().nullable(),

  smear_microscopy_done: z.boolean().default(false),
  smear_microscopy_result: z.string().optional(),
  smear_microscopy_date: z.date().optional().nullable(),

  tst_done: z.boolean().default(false),
  tst_result: z.string().optional(),
  tst_date: z.date().optional().nullable(),

  // Status and Outcome
  tb_case_number: z.string().optional(),
  diagnosis_date: z.date().optional().nullable(),
  final_diagnosis: z.string(),
  referred_for_treatment: z.boolean().default(false),
  treatment_facility: z.string().optional(),

  // Follow-up
  follow_up_date: z.date().optional().nullable(),
  follow_up_status: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface TbMasterlistFormProps {
  initialData?: PresumptiveTbMasterlistEntry;
  onSubmit: (data: PresumptiveTbMasterlistEntry) => Promise<void>;
  isLoading: boolean;
}

export function TbMasterlistForm({
  initialData,
  onSubmit,
  isLoading,
}: TbMasterlistFormProps) {
  // Default values for the form
  const defaultValues: Partial<FormValues> = {
    patient_name: "",
    age: 0,
    sex: "",
    address: "",
    contact_number: "",
    screening_date: new Date(),
    symptoms: {
      cough: false,
      cough_duration_weeks: 0,
      fever: false,
      weight_loss: false,
      night_sweats: false,
      tb_contact: false,
      other: "",
    },
    referral_source: "",
    chest_xray_done: false,
    chest_xray_result: "",
    chest_xray_date: null,
    genexpert_done: false,
    genexpert_result: "",
    genexpert_date: null,
    smear_microscopy_done: false,
    smear_microscopy_result: "",
    smear_microscopy_date: null,
    tst_done: false,
    tst_result: "",
    tst_date: null,
    tb_case_number: "",
    diagnosis_date: null,
    final_diagnosis: "Pending",
    referred_for_treatment: false,
    treatment_facility: "",
    follow_up_date: null,
    follow_up_status: "Scheduled",
  };

  // Initialize the form
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: initialData || defaultValues,
  });

  // Update form values when initialData changes
  useEffect(() => {
    if (initialData) {
      const formData = {
        ...initialData,
        // Convert Firebase timestamps/dates to JavaScript Date objects if necessary
        screening_date:
          initialData.screening_date instanceof Date
            ? initialData.screening_date
            : new Date(initialData.screening_date),
        chest_xray_date:
          initialData.chest_xray_date instanceof Date
            ? initialData.chest_xray_date
            : initialData.chest_xray_date
            ? new Date(initialData.chest_xray_date)
            : null,
        genexpert_date:
          initialData.genexpert_date instanceof Date
            ? initialData.genexpert_date
            : initialData.genexpert_date
            ? new Date(initialData.genexpert_date)
            : null,
        smear_microscopy_date:
          initialData.smear_microscopy_date instanceof Date
            ? initialData.smear_microscopy_date
            : initialData.smear_microscopy_date
            ? new Date(initialData.smear_microscopy_date)
            : null,
        tst_date:
          initialData.tst_date instanceof Date
            ? initialData.tst_date
            : initialData.tst_date
            ? new Date(initialData.tst_date)
            : null,
        diagnosis_date:
          initialData.diagnosis_date instanceof Date
            ? initialData.diagnosis_date
            : initialData.diagnosis_date
            ? new Date(initialData.diagnosis_date)
            : null,
        follow_up_date:
          initialData.follow_up_date instanceof Date
            ? initialData.follow_up_date
            : initialData.follow_up_date
            ? new Date(initialData.follow_up_date)
            : null,
      };

      form.reset(formData);
    }
  }, [initialData, form]);

  // Watch form fields for conditional rendering
  const cough = form.watch("symptoms.cough");
  const chestXrayDone = form.watch("chest_xray_done");
  const genexpertDone = form.watch("genexpert_done");
  const smearMicroscopyDone = form.watch("smear_microscopy_done");
  const tstDone = form.watch("tst_done");
  const referredForTreatment = form.watch("referred_for_treatment");
  const finalDiagnosis = form.watch("final_diagnosis");

  // Handle form submission
  const handleSubmit = async (values: FormValues) => {
    try {
      await onSubmit(values as PresumptiveTbMasterlistEntry);
    } catch (error) {
      console.error("Error submitting form:", error);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        {/* Patient Information Section */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Patient Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="patient_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Patient Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Full name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="age"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Age</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          {...field}
                          onChange={(e) =>
                            field.onChange(parseInt(e.target.value) || 0)
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="sex"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sex</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Male">Male</SelectItem>
                          <SelectItem value="Female">Female</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Address</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Patient's complete address"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="contact_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contact Number</FormLabel>
                  <FormControl>
                    <Input placeholder="Phone number" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* Screening Information Section */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Screening Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="screening_date"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Screening Date</FormLabel>
                  <DatePicker
                    date={field.value}
                    setDate={(date) => {
                      if (date) field.onChange(date);
                    }}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-4">
              <FormLabel>Symptoms</FormLabel>

              <div className="space-y-2">
                <FormField
                  control={form.control}
                  name="symptoms.cough"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>Cough</FormLabel>
                      </div>
                    </FormItem>
                  )}
                />

                {cough && (
                  <FormField
                    control={form.control}
                    name="symptoms.cough_duration_weeks"
                    render={({ field }) => (
                      <FormItem className="ml-7">
                        <FormLabel>Duration (weeks)</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            {...field}
                            onChange={(e) =>
                              field.onChange(parseInt(e.target.value) || 0)
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>

              <FormField
                control={form.control}
                name="symptoms.fever"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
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
                name="symptoms.weight_loss"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Unexplained Weight Loss</FormLabel>
                    </div>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="symptoms.night_sweats"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Night Sweats</FormLabel>
                    </div>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="symptoms.tb_contact"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>TB Contact</FormLabel>
                    </div>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="symptoms.other"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Other Symptoms</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Any other symptoms" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="referral_source"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Referral Source</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value || ""}
                    value={field.value || ""}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select referral source" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="self-reporting">
                        Self-reporting
                      </SelectItem>
                      <SelectItem value="barangay_health_worker">
                        Barangay Health Worker
                      </SelectItem>
                      <SelectItem value="contact_tracing">
                        Contact Tracing
                      </SelectItem>
                      <SelectItem value="community_screening">
                        Community Screening
                      </SelectItem>
                      <SelectItem value="private_practitioner">
                        Private Practitioner
                      </SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* Diagnostic Information Section */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Diagnostic Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Chest X-Ray */}
            <div className="space-y-4">
              <FormField
                control={form.control}
                name="chest_xray_done"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Chest X-Ray Done</FormLabel>
                    </div>
                  </FormItem>
                )}
              />

              {chestXrayDone && (
                <>
                  <FormField
                    control={form.control}
                    name="chest_xray_result"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Chest X-Ray Result</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value || ""}
                          value={field.value || ""}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select result" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Normal">Normal</SelectItem>
                            <SelectItem value="Suggestive of TB">
                              Suggestive of TB
                            </SelectItem>
                            <SelectItem value="Abnormal, not TB">
                              Abnormal, not TB
                            </SelectItem>
                            <SelectItem value="Pending">Pending</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="chest_xray_date"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Chest X-Ray Date</FormLabel>
                        <DatePicker
                          date={field.value || undefined}
                          setDate={(date) => field.onChange(date)}
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}
            </div>

            {/* GeneXpert */}
            <div className="space-y-4">
              <FormField
                control={form.control}
                name="genexpert_done"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>GeneXpert Done</FormLabel>
                    </div>
                  </FormItem>
                )}
              />

              {genexpertDone && (
                <>
                  <FormField
                    control={form.control}
                    name="genexpert_result"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>GeneXpert Result</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value || ""}
                          value={field.value || ""}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select result" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="MTB Detected">
                              MTB Detected
                            </SelectItem>
                            <SelectItem value="MTB Not Detected">
                              MTB Not Detected
                            </SelectItem>
                            <SelectItem value="Error/Invalid">
                              Error/Invalid
                            </SelectItem>
                            <SelectItem value="Pending">Pending</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="genexpert_date"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>GeneXpert Date</FormLabel>
                        <DatePicker
                          date={field.value || undefined}
                          setDate={(date) => field.onChange(date)}
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}
            </div>

            {/* Smear Microscopy */}
            <div className="space-y-4">
              <FormField
                control={form.control}
                name="smear_microscopy_done"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Smear Microscopy Done</FormLabel>
                    </div>
                  </FormItem>
                )}
              />

              {smearMicroscopyDone && (
                <>
                  <FormField
                    control={form.control}
                    name="smear_microscopy_result"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Smear Microscopy Result</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value || ""}
                          value={field.value || ""}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select result" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Positive">Positive</SelectItem>
                            <SelectItem value="Negative">Negative</SelectItem>
                            <SelectItem value="Pending">Pending</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="smear_microscopy_date"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Smear Microscopy Date</FormLabel>
                        <DatePicker
                          date={field.value || undefined}
                          setDate={(date) => field.onChange(date)}
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}
            </div>

            {/* TST/Tuberculin Skin Test */}
            <div className="space-y-4">
              <FormField
                control={form.control}
                name="tst_done"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Tuberculin Skin Test (TST) Done</FormLabel>
                    </div>
                  </FormItem>
                )}
              />

              {tstDone && (
                <>
                  <FormField
                    control={form.control}
                    name="tst_result"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>TST Result</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value || ""}
                          value={field.value || ""}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select result" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Positive">Positive</SelectItem>
                            <SelectItem value="Negative">Negative</SelectItem>
                            <SelectItem value="Pending">Pending</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="tst_date"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>TST Date</FormLabel>
                        <DatePicker
                          date={field.value || undefined}
                          setDate={(date) => field.onChange(date)}
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Diagnosis and Follow-up Section */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Diagnosis and Follow-up</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="tb_case_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>TB Case Number</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="TB case number (if diagnosed)"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    Unique identifier for tracking the TB case
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="final_diagnosis"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Final Diagnosis</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                    value={field.value}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select diagnosis" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="Pending">Pending</SelectItem>
                      <SelectItem value="TB Confirmed">TB Confirmed</SelectItem>
                      <SelectItem value="TB Ruled Out">TB Ruled Out</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {finalDiagnosis === "TB Confirmed" && (
              <FormField
                control={form.control}
                name="diagnosis_date"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Diagnosis Date</FormLabel>
                    <DatePicker
                      date={field.value || undefined}
                      setDate={(date: Date | undefined) => field.onChange(date)}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="referred_for_treatment"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel>Referred for Treatment</FormLabel>
                  </div>
                </FormItem>
              )}
            />

            {referredForTreatment && (
              <FormField
                control={form.control}
                name="treatment_facility"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Treatment Facility</FormLabel>
                    <FormControl>
                      <Input placeholder="Facility name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="follow_up_date"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Follow-up Date</FormLabel>
                  <DatePicker
                    date={field.value || undefined}
                    setDate={(date) => field.onChange(date)}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="follow_up_status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Follow-up Status</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value || ""}
                    value={field.value || ""}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select status" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="Scheduled">Scheduled</SelectItem>
                      <SelectItem value="Completed">Completed</SelectItem>
                      <SelectItem value="Missed">Missed</SelectItem>
                      <SelectItem value="Rescheduled">Rescheduled</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button type="submit" disabled={isLoading}>
            {isLoading
              ? "Saving..."
              : initialData
              ? "Update Entry"
              : "Create Entry"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
