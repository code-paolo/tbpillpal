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
import { Tooltip } from "../drug-susceptible-tb-register-form";
import { DrugSusceptibleTbRegisterData } from "../../drug-susceptible-tb-register-schema";
import { SimpleDatePicker } from "../common/simple-date-picker";

export function TreatmentOutcomeSection() {
  const form = useFormContext<DrugSusceptibleTbRegisterData>();
  const outcome = form.watch("treatment_outcome");
  const showDatePicker = outcome !== "ongoing";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2">Treatment Outcome</h2>
        <p className="text-gray-500 text-sm mb-4">
          Final status of TB treatment for this patient
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Treatment Outcome */}
        <FormField
          control={form.control}
          name="treatment_outcome"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                Treatment Outcome
                <Tooltip content="Final status of the patient at the end of treatment. Standard outcomes include: cured, treatment completed, treatment failed, died, lost to follow-up, or not evaluated.">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select outcome" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="cured">Cured</SelectItem>
                  <SelectItem value="treatment_completed">
                    Treatment Completed
                  </SelectItem>
                  <SelectItem value="treatment_failed">
                    Treatment Failed
                  </SelectItem>
                  <SelectItem value="died">Died</SelectItem>
                  <SelectItem value="lost_to_follow_up">
                    Lost to Follow-up
                  </SelectItem>
                  <SelectItem value="not_evaluated">Not Evaluated</SelectItem>
                  <SelectItem value="ongoing">Ongoing</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Outcome Date */}
        {showDatePicker && (
          <FormField
            control={form.control}
            name="outcome_date"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>
                  <span>Outcome Date</span>
                  <Tooltip content="Date when the treatment outcome was determined">
                    <span className="ml-1 text-gray-400 text-xs">(?)</span>
                  </Tooltip>
                </FormLabel>
                <SimpleDatePicker
                  date={field.value}
                  setDate={(date: Date) => field.onChange(date)}
                />
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </div>

      {/* Display guidance based on outcome */}
      {outcome !== "ongoing" && (
        <div className="bg-blue-50 p-4 rounded-md">
          <h4 className="text-sm font-medium text-blue-800 mb-2">
            Outcome Information
          </h4>
          <p className="text-sm text-blue-700">
            {outcome === "cured" &&
              "A pulmonary TB patient with bacteriologically confirmed TB at the beginning of treatment who was smear- or culture-negative in the last month of treatment and on at least one previous occasion."}
            {outcome === "treatment_completed" &&
              "A TB patient who completed treatment without evidence of failure but with no record to show that sputum smear or culture results in the last month of treatment and on at least one previous occasion were negative."}
            {outcome === "treatment_failed" &&
              "A TB patient whose sputum smear or culture is positive at month 5 or later during treatment."}
            {outcome === "died" &&
              "A TB patient who dies for any reason before starting or during the course of treatment."}
            {outcome === "lost_to_follow_up" &&
              "A TB patient who did not start treatment or whose treatment was interrupted for 2 consecutive months or more."}
            {outcome === "not_evaluated" &&
              "A TB patient for whom no treatment outcome is assigned. This includes cases 'transferred out' to another treatment unit and whose treatment outcome is unknown."}
          </p>
        </div>
      )}
    </div>
  );
}
