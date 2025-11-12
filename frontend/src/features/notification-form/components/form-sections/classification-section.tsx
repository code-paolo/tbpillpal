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
import { TbNotificationFormData } from "../../tb-notification-schema";

export function ClassificationSection() {
  const { control, watch } = useFormContext<TbNotificationFormData>();
  const anatomicalSite = watch("anatomical_site");

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-primary">
        D. TB Disease Classification
      </h2>

      {/* Bacteriological Status */}
      <div className="space-y-4">
        <h3 className="text-base font-medium">Bacteriological Status</h3>
        <FormField
          control={control}
          name="bacteriological_status"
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
                      <RadioGroupItem value="bacteriologically_confirmed" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Bacteriologically-confirmed TB
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="clinically_diagnosed" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Clinically-diagnosed TB
                    </FormLabel>
                  </FormItem>
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Drug Resistance Status */}
      <div className="space-y-4">
        <h3 className="text-base font-medium">
          Drug Resistance Bacteriological Status
        </h3>
        <FormField
          control={control}
          name="drug_resistance_status"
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
                      <RadioGroupItem value="drug_susceptible" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Drug-susceptible
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="bacteriologically_confirmed_rr" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Bacteriologically-confirmed RR-TB
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="bacteriologically_confirmed_mdr" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Bacteriologically-confirmed MDR-TB
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="bacteriologically_confirmed_xdr" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Bacteriologically-confirmed XDR-TB
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="clinically_diagnosed_mdr" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Clinically-diagnosed MDR-TB
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="other_drug_resistant" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Other Drug-resistant TB
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="unknown" />
                    </FormControl>
                    <FormLabel className="font-normal">Unknown</FormLabel>
                  </FormItem>
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Registration Group */}
      <div className="space-y-4">
        <h3 className="text-base font-medium">Registration Group</h3>
        <FormField
          control={control}
          name="registration_group"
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
                      <RadioGroupItem value="new" />
                    </FormControl>
                    <FormLabel className="font-normal">New</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="treatment_after_failure" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Treatment After Failure (TAF)
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="relapse" />
                    </FormControl>
                    <FormLabel className="font-normal">Relapse</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="previously_treated_outcome_unknown" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Previously Treated Outcome Unknown (PTOU)
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="treatment_after_lost_to_followup" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Treatment After Lost to Follow-up (TALF)
                    </FormLabel>
                  </FormItem>
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Anatomical Site */}
      <div className="space-y-4">
        <h3 className="text-base font-medium">Anatomical Site</h3>
        <FormField
          control={control}
          name="anatomical_site"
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
                      <RadioGroupItem value="pulmonary" />
                    </FormControl>
                    <FormLabel className="font-normal">Pulmonary</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="extrapulmonary" />
                    </FormControl>
                    <FormLabel className="font-normal">
                      Extra-pulmonary
                    </FormLabel>
                  </FormItem>
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Extra-pulmonary site input */}
        {anatomicalSite === "extrapulmonary" && (
          <FormField
            control={control}
            name="extrapulmonary_site"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Extra-pulmonary Site</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="Specify site" />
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
