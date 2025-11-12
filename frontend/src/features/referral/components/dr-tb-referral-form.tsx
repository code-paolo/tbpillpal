import React, { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/use-toast";

// Zod schema for NTP Referral Form
const ntpReferralSchema = z.object({
  // TB/TPT Case Number
  tb_tpt_case_number: z.string().optional(),

  // Referring Facility Information
  referring_facility: z.object({
    name: z.string().min(1, "Facility name is required"),
    telephone_no: z.string().optional(),
    email_address: z.string().email("Invalid email address").optional(),
    address: z.string().optional(),
  }),

  // Date Referred
  date_referred: z.date(),

  // Patient Information
  patient: z.object({
    full_name: z.object({
      surname: z.string().min(1, "Surname is required"),
      given_name: z.string().min(1, "Given name is required"),
      middle_name: z.string().optional(),
      name_extension: z.string().optional(),
    }),
    age: z.number().min(0, "Age must be positive"),
    sex: z.enum(["M", "F"]),
    weight: z.number().optional(),
    address: z.object({
      type: z.enum(["Permanent", "Temporary"]),
      address: z.string().min(1, "Address is required"),
    }),
  }),

  // Referral Reasons
  referral_type: z.enum([
    "For screening",
    "For start of TB treatment",
    "For continuation of treatment/transfer out",
    "For continuation of treatment decentralize",
    "Contact of a confirmed DS/DR-TB case",
    "Retreatment",
    "For start of TPT",
    "Others",
  ]),

  // High Risk Information
  high_risk: z
    .object({
      clinical_group: z.string().optional(),
      population: z.string().optional(),
      other_factors: z.string().optional(),
    })
    .optional(),

  // Bacteriological Information
  bacteriological: z
    .object({
      status: z.enum(["BC", "EP"]).optional(),
      site: z.enum(["P", "EP"]).optional(),
      drug_susceptibility: z.enum(["DS", "DR", "Unk"]).optional(),
    })
    .optional(),

  // Treatment History
  treatment_history: z.enum(["New", "Retreatment"]).optional(),

  // Treatment Details
  treatment_details: z
    .object({
      date_started: z.date().optional(),
      unit_drugs: z.string().optional(),
      duration_outcome: z.string().optional(),
    })
    .optional(),

  // International Referral (Optional)
  international_referral: z
    .object({
      patient_address: z.string().optional(),
      country: z.string().optional(),
      patient_contact_number: z.string().optional(),
      other_contact_info: z.string().optional(),
      contact_person: z.string().optional(),
      contact_person_info: z.string().optional(),
    })
    .optional(),

  // Laboratory Test Results (Optional)
  lab_results: z
    .array(
      z.object({
        date: z.date().optional(),
        test: z.string().optional(),
        results: z.string().optional(),
      })
    )
    .optional(),

  // Patient Consent
  patient_consent: z.boolean().refine((val) => val === true, {
    message: "Patient consent is required",
  }),

  // Referring DOTS Staff
  referring_dots_staff: z
    .object({
      name: z.string().optional(),
      signature: z.string().optional(),
      cellphone_email: z.string().optional(),
      designation: z.string().optional(),
    })
    .optional(),
});

type NTPReferralFormData = z.infer<typeof ntpReferralSchema>;

export function ReferralForm() {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NTPReferralFormData>({
    resolver: zodResolver(ntpReferralSchema),
    defaultValues: {
      date_referred: new Date(),
      patient: {
        sex: "M",
        address: { type: "Permanent" },
      },
      patient_consent: false,
    },
  });

  const onSubmit = async (data: NTPReferralFormData) => {
    try {
      console.log("NTP Referral Form Data:", data);

      toast({
        title: "Referral Submitted",
        description: "The NTP referral has been successfully processed.",
        variant: "default",
      });
    } catch (error) {
      console.error("Referral submission error:", error);

      toast({
        title: "Submission Error",
        description:
          "There was a problem submitting the referral. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <Card className="w-full max-w-4xl mx-auto">
      <CardHeader>
        <CardTitle>NTP Referral Form</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {/* Top Section: TB/TPT Case Number and Date */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>TB/TPT Case Number</Label>
              <Input
                {...register("tb_tpt_case_number")}
                placeholder="Enter case number"
              />
            </div>
            <div>
              <Label>Date Referred</Label>
              <Input
                type="date"
                value={new Date().toISOString().split("T")[0]}
                readOnly
              />
            </div>
          </div>

          {/* Referring Facility Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">
              Referring Facility Information
            </h3>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label>Name of Facility/Unit</Label>
                <Input
                  {...register("referring_facility.name")}
                  placeholder="Facility Name"
                />
                {errors.referring_facility?.name && (
                  <p className="text-red-500 text-sm">
                    {errors.referring_facility.name.message}
                  </p>
                )}
              </div>
              <div>
                <Label>Telephone No.</Label>
                <Input
                  {...register("referring_facility.telephone_no")}
                  placeholder="Telephone Number"
                />
              </div>
              <div>
                <Label>E-Mail Address</Label>
                <Input
                  {...register("referring_facility.email_address")}
                  placeholder="Email Address"
                />
              </div>
            </div>
          </div>

          {/* Patient Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Patient Information</h3>
            <div className="grid grid-cols-4 gap-4">
              <div>
                <Label>Surname</Label>
                <Input
                  {...register("patient.full_name.surname")}
                  placeholder="Surname"
                />
              </div>
              <div>
                <Label>Given Name</Label>
                <Input
                  {...register("patient.full_name.given_name")}
                  placeholder="Given Name"
                />
              </div>
              <div>
                <Label>Middle Name</Label>
                <Input
                  {...register("patient.full_name.middle_name")}
                  placeholder="Middle Name"
                />
              </div>
              <div>
                <Label>Name Extension</Label>
                <Input
                  {...register("patient.full_name.name_extension")}
                  placeholder="Jr, Sr, III"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label>Age</Label>
                <Input
                  type="number"
                  {...register("patient.age", { valueAsNumber: true })}
                  placeholder="Age"
                />
              </div>
              <div>
                <Label>Sex</Label>
                <Select
                  {...register("patient.sex")}
                  onValueChange={(value) => {
                    // @ts-ignore
                    setValue("patient.sex", value);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select Sex" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="M">Male</SelectItem>
                    <SelectItem value="F">Female</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Weight (kg)</Label>
                <Input
                  type="number"
                  {...register("patient.weight", { valueAsNumber: true })}
                  placeholder="Weight"
                />
              </div>
            </div>
            <div>
              <Label>Patient Address</Label>
              <div className="flex items-center space-x-4">
                <Select
                  {...register("patient.address.type")}
                  onValueChange={(value) => {
                    // @ts-ignore
                    setValue("patient.address.type", value);
                  }}
                >
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Address Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Permanent">Permanent</SelectItem>
                    <SelectItem value="Temporary">Temporary</SelectItem>
                  </SelectContent>
                </Select>
                <Textarea
                  {...register("patient.address.address")}
                  placeholder="Enter address"
                  className="flex-grow"
                />
              </div>
            </div>
          </div>

          {/* Referral Reasons */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Referral Reasons</h3>
            <div>
              <Label>Reason for Referral</Label>
              <Select
                {...register("referral_type")}
                onValueChange={(value) => {
                  // @ts-ignore
                  setValue("referral_type", value);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select Referral Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="For screening">For screening</SelectItem>
                  <SelectItem value="For start of TB treatment">
                    For start of TB treatment
                  </SelectItem>
                  <SelectItem value="For continuation of treatment/transfer out">
                    For continuation of treatment/transfer out
                  </SelectItem>
                  <SelectItem value="For continuation of treatment decentralize">
                    For continuation of treatment decentralize
                  </SelectItem>
                  <SelectItem value="Contact of a confirmed DS/DR-TB case">
                    Contact of a confirmed DS/DR-TB case
                  </SelectItem>
                  <SelectItem value="Retreatment">Retreatment</SelectItem>
                  <SelectItem value="For start of TPT">
                    For start of TPT
                  </SelectItem>
                  <SelectItem value="Others">Others</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>High Risk Clinical Group</Label>
                <Input
                  {...register("high_risk.clinical_group")}
                  placeholder="High Risk Clinical Group"
                />
              </div>
              <div>
                <Label>High Risk Population</Label>
                <Input
                  {...register("high_risk.population")}
                  placeholder="High Risk Population"
                />
              </div>
            </div>
            <div>
              <Label>Other Risk Factors</Label>
              <Input
                {...register("high_risk.other_factors")}
                placeholder="Other Risk Factors"
              />
            </div>
          </div>

          {/* Treatment Details */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Treatment Details</h3>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label>Bacteriological Status</Label>
                <Select
                  {...register("bacteriological.status")}
                  onValueChange={(value) => {
                    // @ts-ignore
                    setValue("bacteriological.status", value);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BC">BC</SelectItem>
                    <SelectItem value="EP">EP</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Anatomical Site</Label>
                <Select
                  {...register("bacteriological.site")}
                  onValueChange={(value) => {
                    // @ts-ignore
                    setValue("bacteriological.site", value);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select Site" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="P">Pulmonary</SelectItem>
                    <SelectItem value="EP">Extra-Pulmonary</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Drug Susceptibility</Label>
                <Select
                  {...register("bacteriological.drug_susceptibility")}
                  onValueChange={(value) => {
                    // @ts-ignore
                    setValue("bacteriological.drug_susceptibility", value);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select Susceptibility" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DS">DS</SelectItem>
                    <SelectItem value="DR">DR</SelectItem>
                    <SelectItem value="Unk">Unknown</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Treatment History</Label>
              <Select
                {...register("treatment_history")}
                onValueChange={(value) => {
                  // @ts-ignore
                  setValue("treatment_history", value);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select Treatment History" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="New">New</SelectItem>
                  <SelectItem value="Retreatment">Retreatment</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label>Date Treatment Started</Label>
                <Input
                  type="date"
                  {...register("treatment_details.date_started")}
                />
              </div>
              <div>
                <Label>Unit-Anti-TB Drugs</Label>
                <Input
                  {...register("treatment_details.unit_drugs")}
                  placeholder="Unit-Anti-TB Drugs"
                />
              </div>
              <div>
                <Label>Duration/Outcome</Label>
                <Input
                  {...register("treatment_details.duration_outcome")}
                  placeholder="Duration/Outcome"
                />
              </div>
            </div>
          </div>

          {/* Patient Consent */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <Controller
                name="patient_consent"
                control={control}
                render={({ field: { value, onChange } }) => (
                  <Checkbox checked={value} onCheckedChange={onChange} />
                )}
              />
              <Label>
                I understand that the Department of Health-National TB Control
                (NTP) is required to collect information regarding my health,
                treatment, and location for the purpose of proper clinical
                management. I hereby authorize the NTP to share my information
                with other health agencies to ensure my continuous care.
              </Label>
            </div>
            {errors.patient_consent && (
              <p className="text-red-500 text-sm">
                {errors.patient_consent.message}
              </p>
            )}
          </div>

          {/* Laboratory Test Results */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Laboratory Test Results</h3>
            <div className="grid grid-cols-3 gap-4">
              <Label className="font-bold">Date</Label>
              <Label className="font-bold">Test</Label>
              <Label className="font-bold">Results</Label>
              {[...Array(5)].map((_, index) => (
                <React.Fragment key={index}>
                  <Input
                    type="date"
                    {...register(`lab_results.${index}.date` as const)}
                  />
                  <Input
                    {...register(`lab_results.${index}.test` as const)}
                    placeholder="Test Name"
                  />
                  <Input
                    {...register(`lab_results.${index}.results` as const)}
                    placeholder="Results"
                  />
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Referring DOTS Staff */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Referring DOTS Staff</h3>
            <div className="grid grid-cols-4 gap-4">
              <div>
                <Label>Name</Label>
                <Input
                  {...register("referring_dots_staff.name")}
                  placeholder="Staff Name"
                />
              </div>
              <div>
                <Label>Signature</Label>
                <Input
                  {...register("referring_dots_staff.signature")}
                  placeholder="Signature"
                />
              </div>
              <div>
                <Label>Cellphone No./Email</Label>
                <Input
                  {...register("referring_dots_staff.cellphone_email")}
                  placeholder="Contact Information"
                />
              </div>
              <div>
                <Label>Designation</Label>
                <Input
                  {...register("referring_dots_staff.designation")}
                  placeholder="Designation"
                />
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Submitting..." : "Submit NTP Referral"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
