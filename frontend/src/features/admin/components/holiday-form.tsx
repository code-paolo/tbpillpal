import React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { format } from "date-fns";
import { CalendarIcon, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { HolidayFormData, holidayService } from "../services/holiday-service";
import Swal from "sweetalert2";

// Local form data interface for internal use
interface LocalHolidayFormData {
  name: string;
  date: Date;
  scope: "national" | "local";
  type: "regular" | "special_non_working" | "special_working" | "custom";
  source: "government" | "custom";
  description: string;
  is_recurring: boolean;
}

// Form validation schema
const holidayFormSchema = z.object({
  name: z.string().min(1, "Holiday name is required"),
  date: z.date({ required_error: "Holiday date is required" }),
  scope: z.enum(["national", "local"], {
    required_error: "Please select a holiday scope",
  }),
  type: z.enum(
    ["regular", "special_non_working", "special_working", "custom"],
    {
      required_error: "Please select a holiday type",
    }
  ),
  source: z.enum(["government", "custom"], {
    required_error: "Please select a holiday source",
  }),
  description: z.string().optional(),
  is_recurring: z.boolean().default(false),
});

interface HolidayFormProps {
  holidayId?: string; // For editing existing holidays
  onSubmit: (data: HolidayFormData) => Promise<void>;
  onCancel: () => void;
  isSubmitting?: boolean;
  initialDate?: Date; // For new holidays
}

export function HolidayForm({
  holidayId,
  onSubmit,
  onCancel,
  isSubmitting = false,
  initialDate,
}: HolidayFormProps) {
  const [isLoading, setIsLoading] = React.useState(!!holidayId);
  const [formKey, setFormKey] = React.useState(0);

  const form = useForm<LocalHolidayFormData>({
    resolver: zodResolver(holidayFormSchema),
    defaultValues: {
      name: "",
      date: initialDate || new Date(),
      scope: "national",
      type: "regular",
      source: "government",
      description: "",
      is_recurring: false,
    },
  });

  // Load holiday data if editing
  React.useEffect(() => {
    if (!holidayId) {
      setIsLoading(false);
      return;
    }

    const loadHoliday = async () => {
      try {
        console.log("=== LOADING HOLIDAY FOR EDITING ===");
        console.log("Holiday ID:", holidayId);

        const holiday = await holidayService.getHolidayById(holidayId);
        if (!holiday) {
          console.error("Holiday not found:", holidayId);
          Swal.fire({
            icon: "error",
            title: "Holiday Not Found",
            text: "The holiday you're trying to edit could not be found.",
          });
          onCancel();
          return;
        }

        console.log("Loaded holiday data:", holiday);
        console.log("- Raw source:", holiday.source);
        console.log("- Raw scope:", holiday.scope);

        // Map legacy values to form values
        const mappedSource =
          holiday.source === "government" ||
          holiday.source === "regional" ||
          holiday.source === "local"
            ? "government"
            : "custom";

        const mappedScope =
          holiday.scope === "regional" ? "local" : holiday.scope;

        console.log("Mapped values:");
        console.log("- Mapped source:", mappedSource);
        console.log("- Mapped scope:", mappedScope);

        // Set form values
        form.reset({
          name: holiday.name,
          date: holiday.date,
          scope: mappedScope,
          type: holiday.type,
          source: mappedSource,
          description: holiday.description || "",
          is_recurring: holiday.is_recurring,
        });

        // Force re-render of Select components
        setFormKey((prev) => prev + 1);

        console.log("Form reset completed");
        console.log("Final form values:", form.getValues());
      } catch (error) {
        console.error("Error loading holiday:", error);
        Swal.fire({
          icon: "error",
          title: "Error Loading Holiday",
          text: "Failed to load holiday data for editing.",
        });
        onCancel();
      } finally {
        setIsLoading(false);
      }
    };

    loadHoliday();
  }, [holidayId, form, onCancel]);

  // Watch for form changes
  React.useEffect(() => {
    const subscription = form.watch((data) => {
      console.log("Form values changed:", data);
    });
    return () => subscription.unsubscribe();
  }, [form.watch]);

  const handleSubmit = async (data: LocalHolidayFormData) => {
    try {
      console.log("=== HOLIDAY FORM SUBMISSION ===");
      console.log("Form data received:", data);
      console.log("- Form data source:", data.source);
      console.log("- Form data scope:", data.scope);
      console.log("- Form data type:", data.type);
      console.log("Holiday ID (for editing):", holidayId);

      // Convert LocalHolidayFormData to HolidayFormData
      const holidayFormData: HolidayFormData = {
        name: data.name,
        date: data.date,
        scope: data.scope,
        type: data.type,
        source: data.source,
        description: data.description,
        is_recurring: data.is_recurring,
      };

      console.log("Converted holiday form data:", holidayFormData);
      console.log("- Final source being submitted:", holidayFormData.source);

      // Show confirmation dialog with change highlighting for editing
      if (holidayId) {
        const originalHoliday = await holidayService.getHolidayById(holidayId);
        if (originalHoliday) {
          const changes = [];

          if (originalHoliday.name !== data.name) {
            changes.push(
              `<div><strong>Name:</strong> ${originalHoliday.name} → ${data.name}</div>`
            );
          }
          if (
            originalHoliday.date.toDateString() !== data.date.toDateString()
          ) {
            changes.push(
              `<div><strong>Date:</strong> ${format(
                originalHoliday.date,
                "MMM dd, yyyy"
              )} → ${format(data.date, "MMM dd, yyyy")}</div>`
            );
          }

          // Map original source for comparison
          const originalMappedSource =
            originalHoliday.source === "government" ||
            originalHoliday.source === "regional" ||
            originalHoliday.source === "local"
              ? "government"
              : "custom";

          if (originalMappedSource !== data.source) {
            changes.push(
              `<div><strong>Source:</strong> ${originalMappedSource} → ${data.source}</div>`
            );
          }

          const originalMappedScope =
            originalHoliday.scope === "regional"
              ? "local"
              : originalHoliday.scope;
          if (originalMappedScope !== data.scope) {
            changes.push(
              `<div><strong>Scope:</strong> ${originalMappedScope} → ${data.scope}</div>`
            );
          }

          if (originalHoliday.type !== data.type) {
            changes.push(
              `<div><strong>Type:</strong> ${originalHoliday.type.replace(
                "_",
                " "
              )} → ${data.type.replace("_", " ")}</div>`
            );
          }

          if ((originalHoliday.description || "") !== data.description) {
            changes.push(
              `<div><strong>Description:</strong> ${
                originalHoliday.description || "(none)"
              } → ${data.description || "(none)"}</div>`
            );
          }

          if (originalHoliday.is_recurring !== data.is_recurring) {
            changes.push(
              `<div><strong>Recurring:</strong> ${
                originalHoliday.is_recurring ? "Yes" : "No"
              } → ${data.is_recurring ? "Yes" : "No"}</div>`
            );
          }

          if (changes.length === 0) {
            Swal.fire({
              icon: "info",
              title: "No Changes Detected",
              text: "No changes were made to the holiday.",
            });
            return;
          }

          const result = await Swal.fire({
            title: "Confirm Holiday Update",
            html: `
              <div style="text-align: left; margin: 20px 0;">
                <div style="font-size: 16px; margin-bottom: 15px;">
                  You are about to update <strong>${
                    originalHoliday.name
                  }</strong>
                </div>
                <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; border-left: 4px solid #17a2b8;">
                  <div style="font-weight: bold; margin-bottom: 10px; color: #17a2b8;">Changes Summary:</div>
                  ${changes.join("")}
                </div>
              </div>
            `,
            icon: "question",
            showCancelButton: true,
            confirmButtonText: "Update Holiday",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#059669",
            cancelButtonColor: "#6b7280",
            allowOutsideClick: false,
            allowEscapeKey: false,
          });

          if (!result.isConfirmed) return;
        }
      } else {
        // Show confirmation dialog for new holidays
        const result = await Swal.fire({
          title: "Confirm Holiday Creation",
          html: `
            <div style="text-align: left; margin: 20px 0;">
              <div style="font-size: 16px; margin-bottom: 15px;">
                You are about to create a new holiday:
              </div>
              <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; border-left: 4px solid #059669;">
                <div style="font-weight: bold; margin-bottom: 10px; color: #059669;">Holiday Details:</div>
                <div><strong>Name:</strong> ${data.name}</div>
                <div><strong>Date:</strong> ${format(
                  data.date,
                  "EEEE, MMMM dd, yyyy"
                )}</div>
                <div><strong>Source:</strong> ${data.source}</div>
                <div><strong>Scope:</strong> ${data.scope}</div>
                <div><strong>Type:</strong> ${data.type.replace("_", " ")}</div>
                ${
                  data.description
                    ? `<div><strong>Description:</strong> ${data.description}</div>`
                    : ""
                }
                <div><strong>Recurring:</strong> ${
                  data.is_recurring ? "Yes" : "No"
                }</div>
              </div>
            </div>
          `,
          icon: "question",
          showCancelButton: true,
          confirmButtonText: "Create Holiday",
          cancelButtonText: "Cancel",
          confirmButtonColor: "#059669",
          cancelButtonColor: "#6b7280",
          allowOutsideClick: false,
          allowEscapeKey: false,
        });

        if (!result.isConfirmed) return;
      }

      // Show loading dialog
      Swal.fire({
        title: holidayId ? "Updating Holiday..." : "Creating Holiday...",
        html: `
          <div style="text-align: center; margin: 20px 0;">
            <div style="font-size: 16px; margin-bottom: 20px;">
              ${
                holidayId
                  ? "Updating holiday information..."
                  : "Creating new holiday..."
              }
            </div>
            <div id="loading-steps" style="text-align: left; max-width: 400px; margin: 0 auto;">
              <div id="step-validate" style="margin: 8px 0; padding: 8px; border-radius: 4px; background: #e3f2fd;">
                <span id="step-validate-icon">⏳</span> Validating holiday data...
              </div>
              <div id="step-save" style="margin: 8px 0; padding: 8px; border-radius: 4px; background: #f5f5f5;">
                <span id="step-save-icon">⏸️</span> ${
                  holidayId ? "Updating database..." : "Saving to database..."
                }
              </div>
              <div id="step-refresh" style="margin: 8px 0; padding: 8px; border-radius: 4px; background: #f5f5f5;">
                <span id="step-refresh-icon">⏸️</span> Refreshing calendar...
              </div>
            </div>
          </div>
        `,
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      const updateStep = (
        stepId: string,
        status: "current" | "completed" | "error",
        message?: string
      ) => {
        const stepElement = document.getElementById(stepId);
        const iconElement = document.getElementById(`${stepId}-icon`);
        if (stepElement && iconElement) {
          if (status === "current") {
            stepElement.style.background = "#e3f2fd";
            iconElement.textContent = "⏳";
          } else if (status === "completed") {
            stepElement.style.background = "#e8f5e8";
            iconElement.textContent = "✅";
          } else if (status === "error") {
            stepElement.style.background = "#ffebee";
            iconElement.textContent = "❌";
          }
          if (message) {
            stepElement.innerHTML = `<span id="${stepId}-icon">${iconElement.textContent}</span> ${message}`;
          }
        }
      };

      try {
        // Step 1: Validate
        updateStep("step-validate", "current");
        await new Promise((resolve) => setTimeout(resolve, 500));
        updateStep("step-validate", "completed", "Holiday data validated");

        // Step 2: Save
        updateStep("step-save", "current");
        await onSubmit(holidayFormData);
        updateStep(
          "step-save",
          "completed",
          holidayId
            ? "Holiday updated successfully"
            : "Holiday saved successfully"
        );

        // Step 3: Refresh
        updateStep("step-refresh", "current");
        await new Promise((resolve) => setTimeout(resolve, 500));
        updateStep("step-refresh", "completed", "Calendar refreshed");

        // Success
        await new Promise((resolve) => setTimeout(resolve, 1000));

        Swal.fire({
          icon: "success",
          title: holidayId ? "Holiday Updated!" : "Holiday Created!",
          text: holidayId
            ? `${data.name} has been updated successfully.`
            : `${data.name} has been created successfully.`,
          timer: 2000,
          showConfirmButton: false,
        });

        console.log("Form submission completed successfully");
        console.log("Current form values after submission:", form.getValues());
      } catch (error) {
        console.error("Error submitting holiday form:", error);
        updateStep("step-save", "error", "Failed to save holiday");

        setTimeout(() => {
          Swal.fire({
            icon: "error",
            title: "Error",
            text:
              error instanceof Error
                ? error.message
                : "Failed to save holiday. Please try again.",
          });
        }, 1000);
      }
    } catch (error) {
      console.error("Error submitting holiday form:", error);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-sm text-muted-foreground">
            Loading holiday data...
          </p>
        </div>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit)}
        className="space-y-6"
        key={formKey}
      >
        {/* Holiday Name */}
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Holiday Name</FormLabel>
              <FormControl>
                <Input placeholder="Enter holiday name" {...field} />
              </FormControl>
              <FormDescription>
                The official name of the holiday
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Holiday Source */}
        <FormField
          control={form.control}
          name="source"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Holiday Source</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select holiday source" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="government">Government</SelectItem>
                  <SelectItem value="custom">Custom/Facility</SelectItem>
                </SelectContent>
              </Select>
              <FormDescription>
                Custom holidays are facility-specific, government holidays are
                official/declared holidays
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Holiday Scope */}
        <FormField
          control={form.control}
          name="scope"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Holiday Scope</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select holiday scope" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="national">National</SelectItem>
                  <SelectItem value="local">Local</SelectItem>
                </SelectContent>
              </Select>
              <FormDescription>
                National holidays apply nationwide, local holidays are
                region/city-specific
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Holiday Type */}
        <FormField
          control={form.control}
          name="type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Holiday Type</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select holiday type" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="regular">Regular Holiday</SelectItem>
                  <SelectItem value="special_non_working">
                    Special Non-Working Holiday
                  </SelectItem>
                  <SelectItem value="special_working">
                    Special Working Holiday
                  </SelectItem>
                  <SelectItem value="custom">Custom Holiday</SelectItem>
                </SelectContent>
              </Select>
              <FormDescription>
                Regular holidays are nationwide, special are non-working, custom
                are facility-specific
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Holiday Date */}
        <FormField
          control={form.control}
          name="date"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel>Holiday Date</FormLabel>
              <Popover>
                <PopoverTrigger asChild>
                  <FormControl>
                    <Button
                      variant={"outline"}
                      className={cn(
                        "w-full pl-3 text-left font-normal",
                        !field.value && "text-muted-foreground"
                      )}
                    >
                      {field.value ? (
                        format(field.value, "PPP")
                      ) : (
                        <span>Pick a date</span>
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
                    disabled={(date) => date < new Date("1900-01-01")}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
              <FormDescription>
                💡 Type date in MM/DD/YYYY format (e.g., 12/25/2024) or click
                the calendar icon
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Description */}
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description (Optional)</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Enter holiday description or additional notes"
                  className="min-h-[80px]"
                  {...field}
                />
              </FormControl>
              <FormDescription>
                Optional details about the holiday
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Is Recurring */}
        <FormField
          control={form.control}
          name="is_recurring"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
              <div className="space-y-0.5">
                <FormLabel className="text-base">Recurring Holiday</FormLabel>
                <FormDescription>
                  ⚠️ This dialog requires completion or cancellation to close
                </FormDescription>
              </div>
              <FormControl>
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              </FormControl>
            </FormItem>
          )}
        />

        {/* Form Actions */}
        <div className="flex gap-3 pt-4">
          <Button type="submit" disabled={isSubmitting} className="flex-1">
            {isSubmitting ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                {holidayId ? "Updating..." : "Creating..."}
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                {holidayId ? "Update Holiday" : "Create Holiday"}
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            <X className="h-4 w-4 mr-2" />
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
