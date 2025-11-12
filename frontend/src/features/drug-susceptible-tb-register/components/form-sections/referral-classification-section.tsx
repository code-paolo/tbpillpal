import React from "react";
import { useFormContext } from "react-hook-form";
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip } from "../drug-susceptible-tb-register-form";
import { DrugSusceptibleTbRegisterData } from "../../drug-susceptible-tb-register-schema";

export function ReferralClassificationSection() {
  const form = useFormContext<DrugSusceptibleTbRegisterData>();
  const referralSource = form.watch("referral_source");
  const siteOfDisease = form.watch("site_of_disease");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2">
          Referral & Classification
        </h2>
        <p className="text-gray-500 text-sm mb-4">
          Information about how the patient was referred and their TB
          classification.
        </p>
      </div>

      {/* Referral Source */}
      <div className="space-y-4">
        <h3 className="text-lg font-medium">Referral Source</h3>
        <FormField
          control={form.control}
          name="referral_source"
          render={({ field }) => (
            <FormItem>
              <FormLabel>How was the patient referred?</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select referral source" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="community_screening">
                    Community Screening
                  </SelectItem>
                  <SelectItem value="health_facility">
                    Health Facility
                  </SelectItem>
                  <SelectItem value="self_referral">Self-Referral</SelectItem>
                  <SelectItem value="contact_tracing">
                    Contact Tracing
                  </SelectItem>
                  <SelectItem value="private_sector">Private Sector</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Other Referral Source */}
        {referralSource === "other" && (
          <FormField
            control={form.control}
            name="referral_source_other"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Please specify other referral source</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder="Specify other referral source"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </div>

      {/* Case Type */}
      <div className="space-y-4">
        <h3 className="text-lg font-medium">Case Type</h3>
        <FormField
          control={form.control}
          name="case_type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Case Classification</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select case type" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="new">New Case</SelectItem>
                  <SelectItem value="relapse">Relapse</SelectItem>
                  <SelectItem value="treatment_after_failure">
                    Treatment After Failure
                  </SelectItem>
                  <SelectItem value="treatment_after_loss_to_follow_up">
                    Treatment After Loss to Follow-up
                  </SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Site of Disease */}
      <div className="space-y-4">
        <h3 className="text-lg font-medium">Site of Disease</h3>
        <FormField
          control={form.control}
          name="site_of_disease"
          render={({ field }) => (
            <FormItem className="space-y-3">
              <FormLabel>Site of Disease</FormLabel>
              <FormControl>
                <RadioGroup
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                  className="flex flex-col space-y-1"
                >
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="pulmonary" />
                    </FormControl>
                    <FormLabel className="font-normal">Pulmonary TB</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="extrapulmonary" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Extrapulmonary TB
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="both" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Both (Pulmonary and Extrapulmonary)
                    </FormLabel>
                  </FormItem>
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Extrapulmonary Site */}
        {(siteOfDisease === "extrapulmonary" || siteOfDisease === "both") && (
          <FormField
            control={form.control}
            name="extrapulmonary_site"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  <span>Extrapulmonary Site</span>
                  <Tooltip content="Specify the site of extrapulmonary TB (e.g., lymphatic, pleural, etc.)">
                    <span className="ml-1 text-gray-400 text-xs">(?)</span>
                  </Tooltip>
                </FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder="e.g., Lymphatic, Pleural, etc."
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </div>
    </div>
  );
}
