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

export function HealthStatusSection() {
  const form = useFormContext<DrugSusceptibleTbRegisterData>();
  const hivStatus = form.watch("hiv_status");
  const dmStatus = form.watch("dm_status");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2">Health Status</h2>
        <p className="text-gray-500 text-sm mb-4">
          Information about HIV and Diabetes Mellitus (DM) status of the patient
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* HIV Status */}
        <FormField
          control={form.control}
          name="hiv_status"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                HIV Status
                <Tooltip content="Patient's HIV status. Important comorbidity that affects TB treatment outcomes.">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select HIV status" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="positive">Positive</SelectItem>
                  <SelectItem value="negative">Negative</SelectItem>
                  <SelectItem value="unknown">Unknown</SelectItem>
                  <SelectItem value="not_tested">Not Tested</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* HIV Test Date */}
        {(hivStatus === "positive" || hivStatus === "negative") && (
          <FormField
            control={form.control}
            name="hiv_test_date"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel className="flex items-center">
                  HIV Test Date
                  <Tooltip content="Date when HIV test was performed. Required for documentation and follow-up.">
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
        )}

        {/* DM Status */}
        <FormField
          control={form.control}
          name="dm_status"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                DM Status
                <Tooltip content="Patient's Diabetes Mellitus status. Important comorbidity that affects TB treatment approach.">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select DM status" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="positive">Positive</SelectItem>
                  <SelectItem value="negative">Negative</SelectItem>
                  <SelectItem value="unknown">Unknown</SelectItem>
                  <SelectItem value="not_tested">Not Tested</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* DM Test Date */}
        {(dmStatus === "positive" || dmStatus === "negative") && (
          <FormField
            control={form.control}
            name="dm_test_date"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel className="flex items-center">
                  DM Test Date
                  <Tooltip content="Date when Diabetes Mellitus test was performed. Required for documentation and follow-up.">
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
        )}
      </div>
    </div>
  );
}
