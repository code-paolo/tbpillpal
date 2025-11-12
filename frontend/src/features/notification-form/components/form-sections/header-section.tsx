import React from "react";
import { useFormContext } from "react-hook-form";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SignaturePad } from "@/components/ui/signature-pad";
import { TbNotificationFormData } from "../../tb-notification-schema";

export function HeaderSection() {
  const { control } = useFormContext<TbNotificationFormData>();

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row gap-4 md:gap-8">
        <div className="flex-1">
          <h2 className="text-lg font-semibold text-primary mb-4">
            Reason for Notification
          </h2>
          <FormField
            control={control}
            name="notification_reason"
            render={({ field }) => (
              <FormItem className="space-y-3">
                <FormControl>
                  <RadioGroup
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                    className="flex flex-col space-y-1"
                  >
                    <FormItem className="flex items-center space-x-3 space-y-0">
                      <FormControl>
                        <RadioGroupItem value="new_diagnosis" />
                      </FormControl>
                      <FormLabel className="font-normal">
                        New / Diagnosis
                      </FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-3 space-y-0">
                      <FormControl>
                        <RadioGroupItem value="update_treatment" />
                      </FormControl>
                      <FormLabel className="font-normal">
                        Update / Start of Treatment
                      </FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-3 space-y-0">
                      <FormControl>
                        <RadioGroupItem value="final_outcome" />
                      </FormControl>
                      <FormLabel className="font-normal">
                        Final Outcome
                      </FormLabel>
                    </FormItem>
                  </RadioGroup>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="flex-1 space-y-4">
          <h2 className="text-lg font-semibold text-primary mb-4">
            Facility Information
          </h2>

          <FormField
            control={control}
            name="facility_name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Name of Facility</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name="ntp_facility_code"
            render={({ field }) => (
              <FormItem>
                <FormLabel>NTP Facility Code</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              control={control}
              name="province"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Province / HUC</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={control}
              name="region"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Region</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>
      </div>

      <div className="pt-4">
        <h2 className="text-lg font-semibold text-primary mb-4">
          Patient's Signature
        </h2>
        <FormField
          control={control}
          name="signature"
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <SignaturePad
                  value={field.value}
                  onChange={field.onChange}
                  label="Patient's Signature over Printed Full Name"
                  width={400}
                  height={150}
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
