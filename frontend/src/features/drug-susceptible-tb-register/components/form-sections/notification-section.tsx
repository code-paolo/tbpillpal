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
import { Tooltip } from "../drug-susceptible-tb-register-form";
import { DrugSusceptibleTbRegisterData } from "../../drug-susceptible-tb-register-schema";

export function NotificationSection() {
  const form = useFormContext<DrugSusceptibleTbRegisterData>();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2">
          Notification & Treatment Start
        </h2>
        <p className="text-gray-500 text-sm mb-4">
          Information about TB notification and the start of treatment
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Date of Notification - Already in the main form */}

        {/* Date of Start of Treatment */}
        <FormField
          control={form.control}
          name="treatment_start_date"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel className="flex items-center">
                Date Start of Treatment
                <Tooltip content="The date when the patient started their TB treatment regimen. Required for monitoring treatment duration and outcomes.">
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
    </div>
  );
}
