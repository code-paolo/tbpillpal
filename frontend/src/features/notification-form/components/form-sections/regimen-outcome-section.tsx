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
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { TbNotificationFormData } from "../../tb-notification-schema";

export function RegimenOutcomeSection() {
  const { control, watch } = useFormContext<TbNotificationFormData>();
  const notificationReason = watch("notification_reason");
  const regimenStart = watch("regimen_start");
  const outcome = watch("outcome");

  return (
    <div className="space-y-8">
      {/* E. Diagnosis (Regimen) */}
      <div className="space-y-6">
        <h2 className="text-lg font-semibold text-primary">
          E. Diagnosis (Regimen)
        </h2>

        {/* Regimen Type at Start */}
        <div className="space-y-4">
          <h3 className="text-base font-medium">
            Regimen Type at Start of Treatment
          </h3>
          <FormField
            control={control}
            name="regimen_start"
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
                        <RadioGroupItem value="2HRZE_4HR" />
                      </FormControl>
                      <FormLabel className="font-normal">2HRZE/4HR</FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-3 space-y-0">
                      <FormControl>
                        <RadioGroupItem value="6H" />
                      </FormControl>
                      <FormLabel className="font-normal">6H</FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-3 space-y-0">
                      <FormControl>
                        <RadioGroupItem value="3HR" />
                      </FormControl>
                      <FormLabel className="font-normal">3HR</FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-3 space-y-0">
                      <FormControl>
                        <RadioGroupItem value="other" />
                      </FormControl>
                      <FormLabel className="font-normal">Other</FormLabel>
                    </FormItem>
                  </RadioGroup>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Show field for "Other" regimen if selected */}
          {regimenStart === "other" && (
            <FormField
              control={control}
              name="regimen_start_other"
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
        </div>

        {/* ITR */}
        <FormField
          control={control}
          name="itr"
          render={({ field }) => (
            <FormItem>
              <FormLabel>ITR (specify, if needed)</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Treatment Start Date */}
        <FormField
          control={control}
          name="treatment_start_date"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel>Treatment Start Date</FormLabel>
              <Popover>
                <PopoverTrigger asChild>
                  <FormControl>
                    <Button
                      variant={"outline"}
                      className={`w-full md:w-auto pl-3 text-left font-normal ${
                        !field.value ? "text-muted-foreground" : ""
                      }`}
                    >
                      {field.value ? (
                        format(field.value, "PPP")
                      ) : (
                        <span>Select date</span>
                      )}
                      <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                    </Button>
                  </FormControl>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={field.value}
                    onSelect={field.onChange}
                    disabled={(date) => date > new Date()}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Regimen Type at End (Final Outcome only) */}
        {notificationReason === "final_outcome" && (
          <FormField
            control={control}
            name="regimen_end"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Regimen Type at End of Treatment</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </div>

      {/* F. Treatment Outcome (Final Outcome only) */}
      {notificationReason === "final_outcome" && (
        <div className="space-y-6">
          <h2 className="text-lg font-semibold text-primary">
            F. Treatment Outcome
          </h2>

          {/* Outcome */}
          <div className="space-y-4">
            <h3 className="text-base font-medium">Outcome</h3>
            <FormField
              control={control}
              name="outcome"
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
                          <RadioGroupItem value="cured" />
                        </FormControl>
                        <FormLabel className="font-normal">Cured</FormLabel>
                      </FormItem>
                      <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                          <RadioGroupItem value="treatment_completed" />
                        </FormControl>
                        <FormLabel className="font-normal">
                          Treatment Completed
                        </FormLabel>
                      </FormItem>
                      <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                          <RadioGroupItem value="failed" />
                        </FormControl>
                        <FormLabel className="font-normal">Failed</FormLabel>
                      </FormItem>
                      <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                          <RadioGroupItem value="died" />
                        </FormControl>
                        <FormLabel className="font-normal">Died</FormLabel>
                      </FormItem>
                      <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                          <RadioGroupItem value="lost_to_followup" />
                        </FormControl>
                        <FormLabel className="font-normal">
                          Lost to Follow-up
                        </FormLabel>
                      </FormItem>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {/* Date of Outcome */}
          <FormField
            control={control}
            name="outcome_date"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>Date of Outcome</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant={"outline"}
                        className={`w-full md:w-auto pl-3 text-left font-normal ${
                          !field.value ? "text-muted-foreground" : ""
                        }`}
                      >
                        {field.value ? (
                          format(field.value, "PPP")
                        ) : (
                          <span>Select date</span>
                        )}
                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={field.value}
                      onSelect={field.onChange}
                      disabled={(date) => date > new Date()}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Reason (if failed, died, or lost to follow-up) */}
          {(outcome === "failed" ||
            outcome === "died" ||
            outcome === "lost_to_followup") && (
            <FormField
              control={control}
              name="outcome_reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Specify reason for the outcome"
                      rows={3}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </div>
      )}
    </div>
  );
}
