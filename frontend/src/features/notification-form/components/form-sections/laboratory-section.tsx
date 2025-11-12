import { useFormContext, useFieldArray } from "react-hook-form";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { CalendarIcon, Plus, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { TbNotificationFormData } from "../../tb-notification-schema";

// Map test types to readable labels
const testTypes = [
  { value: "xpert_mtb_rif", label: "Xpert MTB/RIF" },
  { value: "ultra", label: "ULTRA" },
  { value: "smear_microscopy", label: "Smear Microscopy / TB LAMP" },
  { value: "chest_xray", label: "Chest X-ray" },
  { value: "tuberculin_skin_test", label: "Tuberculin Skin Test" },
  { value: "other", label: "Other" },
];

export function LaboratorySection() {
  const { control } = useFormContext<TbNotificationFormData>();

  const { fields, append, remove } = useFieldArray({
    control,
    name: "laboratory_tests",
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold text-primary">
          B. Laboratory Tests
        </h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            append({
              test_type: "xpert_mtb_rif",
              collection_date: undefined,
              examination_date: undefined,
              reading_date: undefined,
              result: "",
            })
          }
        >
          <Plus className="h-4 w-4 mr-1" /> Add Test
        </Button>
      </div>

      <div className="space-y-6">
        {fields.map((field, index) => (
          <div
            key={field.id}
            className="border rounded-md p-4 bg-white space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-base font-medium">Test #{index + 1}</h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => remove(index)}
                disabled={index === 0 && fields.length === 1}
              >
                <Trash2 className="h-4 w-4 text-red-500" />
              </Button>
            </div>

            {/* Test Types */}
            <div className="space-y-3">
              <FormLabel>Test Type</FormLabel>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-y-2">
                {testTypes.map((type) => (
                  <FormField
                    key={type.value}
                    control={control}
                    name={`laboratory_tests.${index}.test_type`}
                    render={({ field }) => (
                      <FormItem className="flex items-center space-x-2 space-y-0">
                        <FormControl>
                          <Checkbox
                            checked={field.value === type.value}
                            onCheckedChange={() => field.onChange(type.value)}
                          />
                        </FormControl>
                        <FormLabel className="font-normal cursor-pointer">
                          {type.label}
                        </FormLabel>
                      </FormItem>
                    )}
                  />
                ))}
              </div>
            </div>

            {/* Show "Other" input field if "Other" is selected */}
            <FormField
              control={control}
              name={`laboratory_tests.${index}.test_type`}
              render={({ field }) => (
                <>
                  {field.value === "other" ? (
                    <FormField
                      control={control}
                      name={`laboratory_tests.${index}.other_test_name`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Specify Other Test</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="Enter test name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ) : null}
                </>
              )}
            />

            {/* Date Fields */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Collection Date */}
              <FormField
                control={control}
                name={`laboratory_tests.${index}.collection_date`}
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Collection Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant={"outline"}
                            className={`w-full pl-3 text-left font-normal ${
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

              {/* Examination Date */}
              <FormField
                control={control}
                name={`laboratory_tests.${index}.examination_date`}
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Examination Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant={"outline"}
                            className={`w-full pl-3 text-left font-normal ${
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

              {/* Reading Date */}
              <FormField
                control={control}
                name={`laboratory_tests.${index}.reading_date`}
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Reading Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant={"outline"}
                            className={`w-full pl-3 text-left font-normal ${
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
            </div>

            {/* Result */}
            <FormField
              control={control}
              name={`laboratory_tests.${index}.result`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Result</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
