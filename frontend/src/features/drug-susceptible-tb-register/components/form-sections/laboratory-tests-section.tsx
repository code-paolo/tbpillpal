import React from "react";
import { useFormContext, useFieldArray } from "react-hook-form";
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, X, Trash2 } from "lucide-react";
import { Tooltip } from "../drug-susceptible-tb-register-form";
import { DrugSusceptibleTbRegisterData } from "../../drug-susceptible-tb-register-schema";
import { SimpleDatePicker } from "../common/simple-date-picker";

export function LaboratoryTestsSection() {
  const form = useFormContext<DrugSusceptibleTbRegisterData>();

  // Use field array for smear microscopy tests
  const {
    fields: smearFields,
    append: appendSmear,
    remove: removeSmear,
  } = useFieldArray({
    control: form.control,
    name: "tb_smear_microscopy",
  });

  // Use field array for other tests
  const {
    fields: otherTestFields,
    append: appendOtherTest,
    remove: removeOtherTest,
  } = useFieldArray({
    control: form.control,
    name: "other_tests",
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2">Laboratory Tests</h2>
        <p className="text-gray-500 text-sm mb-4">
          Results of diagnostic tests performed for TB diagnosis and monitoring
        </p>
      </div>

      {/* Xpert MTB/RIF */}
      <div className="space-y-4">
        <h3 className="text-lg font-medium">Xpert MTB/RIF</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField
            control={form.control}
            name="xpert_mtb_rif.result"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="flex items-center">
                  Xpert MTB/RIF Result
                  <Tooltip content="Molecular diagnostic test that detects M. tuberculosis DNA and resistance to rifampicin. Key for rapid diagnosis and drug resistance detection.">
                    <span className="ml-1 text-gray-400 text-xs">(?)</span>
                  </Tooltip>
                </FormLabel>
                <Select
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select result" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="Not_done">Not Done</SelectItem>
                    <SelectItem value="MTB_not_detected">
                      MTB Not Detected
                    </SelectItem>
                    <SelectItem value="MTB_detected_Rif_resistance_not_detected">
                      MTB Detected, RIF Resistance Not Detected
                    </SelectItem>
                    <SelectItem value="MTB_detected_Rif_resistance_detected">
                      MTB Detected, RIF Resistance Detected
                    </SelectItem>
                    <SelectItem value="MTB_detected_Rif_resistance_indeterminate">
                      MTB Detected, RIF Resistance Indeterminate
                    </SelectItem>
                    <SelectItem value="Invalid_Error_No_result">
                      Invalid/Error/No Result
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="xpert_mtb_rif.date"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>Test Date</FormLabel>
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

      {/* TB Smear Microscopy */}
      <div className="space-y-4 mt-8">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-medium">TB Smear Microscopy</h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              appendSmear({
                result: "Not_done",
                month: "Baseline",
                date: new Date(),
              })
            }
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Test
          </Button>
        </div>

        <div className="space-y-4">
          <FormLabel className="flex items-center">
            Smear Microscopy Results
            <Tooltip content="Series of sputum smear examinations to detect acid-fast bacilli (AFB). Critical for diagnosis and monitoring treatment response.">
              <span className="ml-1 text-gray-400 text-xs">(?)</span>
            </Tooltip>
          </FormLabel>

          {smearFields.length === 0 && (
            <p className="text-gray-500 text-sm">
              No smear tests added yet. Add a test using the button above.
            </p>
          )}

          {smearFields.map((field, index) => (
            <div
              key={field.id}
              className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 border rounded-md bg-gray-50"
            >
              <FormField
                control={form.control}
                name={`tb_smear_microscopy.${index}.month`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Time Point</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select time point" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Baseline">Baseline</SelectItem>
                        <SelectItem value="Month_2">Month 2</SelectItem>
                        <SelectItem value="Month_3">Month 3</SelectItem>
                        <SelectItem value="Month_5">Month 5</SelectItem>
                        <SelectItem value="End_of_treatment">
                          End of Treatment
                        </SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name={`tb_smear_microscopy.${index}.result`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Result</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select result" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Not_done">Not Done</SelectItem>
                        <SelectItem value="Negative">Negative</SelectItem>
                        <SelectItem value="Scanty_(1-9_AFB)">
                          Scanty (1-9 AFB)
                        </SelectItem>
                        <SelectItem value="1+">1+</SelectItem>
                        <SelectItem value="2+">2+</SelectItem>
                        <SelectItem value="3+">3+</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex items-end gap-2">
                <FormField
                  control={form.control}
                  name={`tb_smear_microscopy.${index}.date`}
                  render={({ field }) => (
                    <FormItem className="flex-1">
                      <FormLabel>Date</FormLabel>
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

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeSmear(index)}
                  className="mb-2"
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Chest X-ray */}
      <div className="space-y-4 mt-8">
        <h3 className="text-lg font-medium">Chest X-ray</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField
            control={form.control}
            name="chest_xray.result"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="flex items-center">
                  Chest X-ray Result
                  <Tooltip content="Radiological examination of the chest to detect abnormalities consistent with TB. Particularly important for diagnosing smear-negative and extrapulmonary TB.">
                    <span className="ml-1 text-gray-400 text-xs">(?)</span>
                  </Tooltip>
                </FormLabel>
                <Select
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select result" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="Not_done">Not Done</SelectItem>
                    <SelectItem value="Normal">Normal</SelectItem>
                    <SelectItem value="Suggestive_of_TB">
                      Suggestive of TB
                    </SelectItem>
                    <SelectItem value="Other_pathology">
                      Other Pathology
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="chest_xray.date"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>Test Date</FormLabel>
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

      {/* Other Tests */}
      <div className="space-y-4 mt-8">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-medium">Other Tests</h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              appendOtherTest({
                test_name: "",
                result: "",
                date: new Date(),
              })
            }
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Test
          </Button>
        </div>

        {otherTestFields.length === 0 && (
          <p className="text-gray-500 text-sm">
            No other tests added yet. Add a test using the button above.
          </p>
        )}

        {otherTestFields.map((field, index) => (
          <div
            key={field.id}
            className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 border rounded-md bg-gray-50"
          >
            <FormField
              control={form.control}
              name={`other_tests.${index}.test_name`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Test Name</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="e.g., HIV Test, LPA, Culture"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name={`other_tests.${index}.result`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Result</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Enter result" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex items-end gap-2">
              <FormField
                control={form.control}
                name={`other_tests.${index}.date`}
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>Date</FormLabel>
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

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeOtherTest(index)}
                className="mb-2"
              >
                <Trash2 className="h-4 w-4 text-red-500" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
