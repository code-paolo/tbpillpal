import React from "react";
import { useFormContext } from "react-hook-form";
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip } from "../drug-susceptible-tb-register-form";
import { DrugSusceptibleTbRegisterData } from "../../drug-susceptible-tb-register-schema";

export function RemarksSection() {
  const form = useFormContext<DrugSusceptibleTbRegisterData>();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2">Remarks</h2>
        <p className="text-gray-500 text-sm mb-4">
          Additional notes and observations about the TB case
        </p>
      </div>

      <FormField
        control={form.control}
        name="remarks"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="flex items-center">
              Remarks
              <Tooltip content="Any additional observations, notes, or special circumstances related to this TB case that are not captured in other fields.">
                <span className="ml-1 text-gray-400 text-xs">(?)</span>
              </Tooltip>
            </FormLabel>
            <FormControl>
              <Textarea
                placeholder="Enter any additional information, observations, or notes here"
                className="min-h-[120px]"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}
