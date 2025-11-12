import React from "react";
import { useFormContext } from "react-hook-form";
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tooltip } from "../drug-susceptible-tb-register-form";
import { DrugSusceptibleTbRegisterData } from "../../drug-susceptible-tb-register-schema";
import { SimpleDatePicker } from "../common/simple-date-picker";

export function DemographicsSection() {
  const form = useFormContext<DrugSusceptibleTbRegisterData>();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2">Patient Demographics</h2>
        <p className="text-gray-500 text-sm mb-4">
          Basic information about the patient being registered for
          Drug-Susceptible TB treatment.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* TB Case Number */}
        <FormField
          control={form.control}
          name="tb_case_number"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                TB Case Number
                <Tooltip content="Unique identifier assigned to this TB case. Format should follow DOH guidelines.">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <FormControl>
                <Input placeholder="e.g., TB-2023-12345" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Screening Date */}
        <FormField
          control={form.control}
          name="screening_date"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel>Screening Date</FormLabel>
              <SimpleDatePicker
                date={field.value}
                setDate={(date: Date) => field.onChange(date)}
              />
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Patient Full Name */}
        <FormField
          control={form.control}
          name="patient_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                Patient's Full Name
                <Tooltip content="Patient's complete name as it appears in official documents">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <FormControl>
                <Input placeholder="Full Name" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Sex at Birth */}
        <FormField
          control={form.control}
          name="sex"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                Sex
                <Tooltip content="Patient's biological sex at birth">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select sex" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Date of Birth */}
        <FormField
          control={form.control}
          name="date_of_birth"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel className="flex items-center">
                Date of Birth
                <Tooltip content="Patient's date of birth. Used to calculate age and for identification purposes.">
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

        {/* Age */}
        <FormField
          control={form.control}
          name="age"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                Age
                <Tooltip content="Patient's age in years at the time of registration">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={0}
                  max={120}
                  {...field}
                  onChange={(e) =>
                    field.onChange(parseInt(e.target.value) || 0)
                  }
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* PhilHealth Number */}
        <FormField
          control={form.control}
          name="philhealth_number"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                PhilHealth Number
                <Tooltip content="The patient's PhilHealth ID number, if available">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <FormControl>
                <Input placeholder="XX-XXXXXXXXX-X" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Contact Number */}
        <FormField
          control={form.control}
          name="contact_number"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center">
                Contact Number
                <Tooltip content="Patient's primary contact number for follow-ups and communication">
                  <span className="ml-1 text-gray-400 text-xs">(?)</span>
                </Tooltip>
              </FormLabel>
              <FormControl>
                <Input placeholder="+63 XXX XXX XXXX" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Address Information */}
      <div className="mt-4">
        <h3 className="text-lg font-medium mb-4">Permanent Address</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <FormField
            control={form.control}
            name="address.street"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Street/House #</FormLabel>
                <FormControl>
                  <Input placeholder="Street address" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="address.barangay"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Barangay</FormLabel>
                <FormControl>
                  <Input placeholder="Barangay" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="address.city_municipality"
            render={({ field }) => (
              <FormItem>
                <FormLabel>City/Municipality</FormLabel>
                <FormControl>
                  <Input placeholder="City/Municipality" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="address.province"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Province</FormLabel>
                <FormControl>
                  <Input placeholder="Province" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="address.region"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Region</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select region" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="NCR">
                      National Capital Region (NCR)
                    </SelectItem>
                    <SelectItem value="CAR">
                      Cordillera Administrative Region (CAR)
                    </SelectItem>
                    <SelectItem value="REGION_I">Region I (Ilocos)</SelectItem>
                    <SelectItem value="REGION_II">
                      Region II (Cagayan Valley)
                    </SelectItem>
                    <SelectItem value="REGION_III">
                      Region III (Central Luzon)
                    </SelectItem>
                    <SelectItem value="REGION_IV-A">
                      Region IV-A (CALABARZON)
                    </SelectItem>
                    <SelectItem value="REGION_IV-B">
                      Region IV-B (MIMAROPA)
                    </SelectItem>
                    <SelectItem value="REGION_V">Region V (Bicol)</SelectItem>
                    <SelectItem value="REGION_VI">
                      Region VI (Western Visayas)
                    </SelectItem>
                    <SelectItem value="REGION_VII">
                      Region VII (Central Visayas)
                    </SelectItem>
                    <SelectItem value="REGION_VIII">
                      Region VIII (Eastern Visayas)
                    </SelectItem>
                    <SelectItem value="REGION_IX">
                      Region IX (Zamboanga Peninsula)
                    </SelectItem>
                    <SelectItem value="REGION_X">
                      Region X (Northern Mindanao)
                    </SelectItem>
                    <SelectItem value="REGION_XI">Region XI (Davao)</SelectItem>
                    <SelectItem value="REGION_XII">
                      Region XII (SOCCSKSARGEN)
                    </SelectItem>
                    <SelectItem value="REGION_XIII">
                      Region XIII (Caraga)
                    </SelectItem>
                    <SelectItem value="BARMM">BARMM</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>

      {/* Special Population Groups */}
      <div className="mt-6">
        <FormField
          control={form.control}
          name="special_population"
          render={() => (
            <FormItem>
              <div className="mb-4">
                <FormLabel>Special Population Groups</FormLabel>
                <FormDescription>
                  Select all that apply to the patient
                </FormDescription>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="special_population.indigenous"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">
                        Indigenous People
                      </FormLabel>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="special_population.pregnant"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">Pregnant</FormLabel>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="special_population.pwd"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">
                        Person with Disability
                      </FormLabel>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="special_population.health_worker"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">
                        Health Care Worker
                      </FormLabel>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="special_population.diabetic"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">Diabetic</FormLabel>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="special_population.prisoner"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">
                        Prisoner/Detainee
                      </FormLabel>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="special_population.elderly"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">
                        Elderly (≥60 years)
                      </FormLabel>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="special_population.child"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">
                        Child (0-14 years)
                      </FormLabel>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="special_population.plhiv"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">
                        Person Living with HIV
                      </FormLabel>
                    </FormItem>
                  )}
                />
              </div>
            </FormItem>
          )}
        />
      </div>
    </div>
  );
}
