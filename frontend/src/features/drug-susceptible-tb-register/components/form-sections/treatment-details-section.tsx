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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tooltip } from "../drug-susceptible-tb-register-form";
import { DrugSusceptibleTbRegisterData } from "../../drug-susceptible-tb-register-schema";
import { SimpleDatePicker } from "../common/simple-date-picker";

export function TreatmentDetailsSection() {
  const form = useFormContext<DrugSusceptibleTbRegisterData>();
  const treatmentRegimen = form.watch("treatment_regimen");
  const treatmentSupporterType = form.watch("treatment_supporter_type");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2">Treatment Details</h2>
        <p className="text-gray-500 text-sm mb-4">
          Information about the TB treatment regimen, location, and support
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Treatment Regimen */}
        <FormField
          control={form.control}
          name="treatment_regimen"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                Treatment Regimen at Start
                <Tooltip content="The medication regimen prescribed at the start of treatment. Standard regimens include combinations of isoniazid (H), rifampicin (R), pyrazinamide (Z), and ethambutol (E) for specified durations.">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select regimen" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="2HRZE_4HR">
                    2HRZE/4HR (6 months)
                  </SelectItem>
                  <SelectItem value="2HRZE_10HR">
                    2HRZE/10HR (12 months)
                  </SelectItem>
                  <SelectItem value="2HRZ_4HR">2HRZ/4HR (6 months)</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {treatmentRegimen === "other" && (
          <FormField
            control={form.control}
            name="treatment_regimen_other"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Specify Other Regimen</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="Specify regimen" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        {/* Treatment Start Date (in notification section) */}

        {/* Treatment End Date */}
        <FormField
          control={form.control}
          name="treatment_end_date"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel>Expected End Date</FormLabel>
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

        {/* Treatment Location */}
        <FormField
          control={form.control}
          name="treatment_location"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                Location of Treatment
                <Tooltip content="The health facility where the patient receives treatment. Important for tracking treatment delivery and patient follow-up.">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <FormControl>
                <Input
                  {...field}
                  placeholder="e.g., San Lazaro TB-DOTS Clinic"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Treatment Supporter Type */}
        <FormField
          control={form.control}
          name="treatment_supporter_type"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                Type of Treatment Supporter
                <Tooltip content="Person who provides Directly Observed Treatment (DOT) support to ensure patient adherence. May be a healthcare worker, family member, or community volunteer.">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select supporter type" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="health_worker">Health Worker</SelectItem>
                  <SelectItem value="family_member">Family Member</SelectItem>
                  <SelectItem value="community_volunteer">
                    Community Volunteer
                  </SelectItem>
                  <SelectItem value="none">None (Self-Administered)</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Treatment Supporter Name */}
        {treatmentSupporterType && treatmentSupporterType !== "none" && (
          <FormField
            control={form.control}
            name="treatment_supporter_name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Treatment Supporter Name</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder="Full name of treatment supporter"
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
