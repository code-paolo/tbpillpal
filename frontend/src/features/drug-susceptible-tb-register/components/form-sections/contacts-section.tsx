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

export function ContactsSection() {
  const form = useFormContext<DrugSusceptibleTbRegisterData>();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2">Contact Investigation</h2>
        <p className="text-gray-500 text-sm mb-4">
          Information about close contacts of the TB patient
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Number of Contacts */}
        <FormField
          control={form.control}
          name="number_of_contacts"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                Number of Contacts
                <Tooltip content="The total number of household members or close contacts identified for contact tracing. Important for TB control and prevention.">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={0}
                  {...field}
                  value={field.value || ""}
                  onChange={(e) =>
                    field.onChange(
                      e.target.value ? parseInt(e.target.value) : null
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
