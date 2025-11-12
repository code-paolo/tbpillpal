import React, { useEffect } from "react";
import { format } from "date-fns";
import { UseFormReturn } from "react-hook-form";
import {
  Check,
  ChevronsUpDown,
  Plus,
  CalendarIcon,
  Milestone,
  TrendingUp,
  TrendingDown,
  Activity,
  Minus,
  AlertTriangle,
  Sparkles,
  CircleDashed,
  FileText,
  UserRound,
  ChevronRight,
  Stethoscope,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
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
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/slider";

// Import milestone options and utils
import { MILESTONE_OPTIONS_WITH_DESCRIPTIONS } from "../utils/milestone-data";
import { getMilestoneIcon } from "../utils/milestone-utils";

interface MilestoneFormProps {
  form: UseFormReturn<any>;
  onSubmit: (data: any) => void;
  loading: boolean;
  patients: any[];
  patientId?: string;
  selectedPatient: string | null;
  setSelectedPatient: (id: string) => void;
  milestoneOpen: boolean;
  setMilestoneOpen: (open: boolean) => void;
  milestoneSearch: string;
  setMilestoneSearch: (search: string) => void;
  filteredMilestones: string[];
  milestoneOptions: string[];
}

// Create speedometer-style progress gauge
const ProgressGauge = ({ score }: { score: number }) => {
  const normalizedScore = Math.max(-5, Math.min(5, score));
  // Calculate rotation angle: -5 = -90deg, 0 = 0deg, +5 = 90deg
  const angle = (normalizedScore / 5) * 90;

  return (
    <div className="relative w-full max-w-[280px] mx-auto mt-2 mb-4">
      <div className="aspect-[2/1] relative flex items-end justify-center">
        {/* Gauge background */}
        <div className="absolute bottom-0 left-0 right-0 h-[50%] overflow-hidden rounded-t-full border border-b-0 border-gray-200 bg-gray-50 flex items-end">
          {/* Color segments */}
          <div className="w-full h-[95%] relative rounded-t-full overflow-hidden">
            <div
              className="absolute inset-0 bg-gradient-to-r from-red-500 via-amber-500 to-amber-300"
              style={{ clipPath: "polygon(0 0, 33% 0, 33% 100%, 0% 100%)" }}
            ></div>
            <div
              className="absolute inset-0 bg-gradient-to-r from-amber-300 via-blue-400 to-blue-400"
              style={{ clipPath: "polygon(33% 0, 67% 0, 67% 100%, 33% 100%)" }}
            ></div>
            <div
              className="absolute inset-0 bg-gradient-to-r from-blue-400 via-emerald-400 to-emerald-600"
              style={{
                clipPath: "polygon(67% 0, 100% 0, 100% 100%, 67% 100%)",
              }}
            ></div>

            {/* Scale markers */}
            <div className="absolute bottom-0 left-0 right-0 h-8 flex items-end px-1">
              {[-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map((val) => (
                <div key={val} className="flex-1 flex flex-col items-center">
                  <div
                    className={`h-3 w-0.5 bg-white/50 ${
                      val === 0 ? "h-4" : ""
                    }`}
                  ></div>
                  <span className="text-[9px] text-white mt-0.5 font-medium">
                    {val > 0 ? `+${val}` : val}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Needle */}
        <div
          className="absolute bottom-0 left-1/2 h-[calc(50%-8px)] origin-bottom -translate-x-1/2 transition-transform duration-700 ease-elastic pointer-events-none z-20"
          style={{ transform: `translateX(-50%) rotate(${angle}deg)` }}
        >
          <div className="w-1 h-full bg-gray-800 rounded-t-full"></div>
          <div className="w-5 h-5 rounded-full bg-gray-800 border-4 border-white absolute bottom-0 -ml-2 shadow-md"></div>
        </div>

        {/* Value display */}
        <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 z-30">
          <div className="w-14 h-14 rounded-full bg-white border-2 border-gray-200 shadow-md flex items-center justify-center">
            <span
              className={`text-lg font-bold ${
                score > 0
                  ? "text-emerald-600"
                  : score < 0
                  ? "text-amber-600"
                  : "text-blue-600"
              }`}
            >
              {score > 0 ? "+" : ""}
              {score}
            </span>
          </div>
        </div>
      </div>

      {/* Labels */}
      <div className="flex justify-between mt-4 px-2">
        <div className="text-left">
          <Badge
            variant="outline"
            className="bg-red-50 text-red-800 border-red-200"
          >
            Significant Setback
          </Badge>
        </div>
        <div className="text-center">
          <Badge
            variant="outline"
            className="bg-blue-50 text-blue-800 border-blue-200"
          >
            Neutral
          </Badge>
        </div>
        <div className="text-right">
          <Badge
            variant="outline"
            className="bg-emerald-50 text-emerald-800 border-emerald-200"
          >
            Significant Improvement
          </Badge>
        </div>
      </div>
    </div>
  );
};

// Get trend badge information based on score
const getTrendBadge = (score: number) => {
  if (score > 3) {
    return {
      label: "Significant Improvement",
      color:
        "bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-emerald-200",
    };
  }
  if (score > 0) {
    return {
      label: "Improvement",
      color: "bg-green-100 text-green-800 hover:bg-green-100 border-green-200",
    };
  }
  if (score === 0) {
    return {
      label: "Stable",
      color: "bg-blue-100 text-blue-800 hover:bg-blue-100 border-blue-200",
    };
  }
  if (score > -3) {
    return {
      label: "Minor Setback",
      color: "bg-amber-100 text-amber-800 hover:bg-amber-100 border-amber-200",
    };
  }
  return {
    label: "Significant Setback",
    color: "bg-red-100 text-red-800 hover:bg-red-100 border-red-200",
  };
};

// Get event type badge and icon
const getEventTypeBadge = (subject: string) => {
  const eventInfo = MILESTONE_OPTIONS_WITH_DESCRIPTIONS[subject];
  if (!eventInfo)
    return {
      icon: CircleDashed,
      label: "Unclassified",
      color: "bg-gray-100 text-gray-800 hover:bg-gray-100 border-gray-200",
    };

  if (eventInfo.type === "positive") {
    return {
      icon: Sparkles,
      label: "Positive Event",
      color:
        "bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-emerald-200",
    };
  }

  if (eventInfo.type === "negative") {
    return {
      icon: AlertTriangle,
      label: "Negative Event",
      color: "bg-amber-100 text-amber-800 hover:bg-amber-100 border-amber-200",
    };
  }

  return {
    icon: CircleDashed,
    label: "Neutral Event",
    color: "bg-blue-100 text-blue-800 hover:bg-blue-100 border-blue-200",
  };
};

export const MilestoneForm: React.FC<MilestoneFormProps> = ({
  form,
  onSubmit,
  loading,
  patients,
  patientId,
  selectedPatient,
  setSelectedPatient,
  milestoneOpen,
  setMilestoneOpen,
  milestoneSearch,
  setMilestoneSearch,
  filteredMilestones,
  milestoneOptions,
}) => {
  // Auto-set score when recovery_subject changes
  useEffect(() => {
    const subject = form.watch("recovery_subject");
    if (subject && MILESTONE_OPTIONS_WITH_DESCRIPTIONS[subject]) {
      const score = MILESTONE_OPTIONS_WITH_DESCRIPTIONS[subject].defaultScore;
      form.setValue("recovery_score", score);

      // Also update the recovery_trend based on positive/negative
      const type = MILESTONE_OPTIONS_WITH_DESCRIPTIONS[subject].type;
      form.setValue(
        "recovery_trend",
        type === "positive"
          ? "positive"
          : type === "negative"
          ? "negative"
          : "neutral"
      );
    }
  }, [form.watch("recovery_subject")]);

  const selectedSubject = form.watch("recovery_subject");
  const eventType = selectedSubject
    ? MILESTONE_OPTIONS_WITH_DESCRIPTIONS[selectedSubject]?.type
    : null;

  return (
    <Card className="border-gray-200 shadow-md overflow-hidden">
      <CardHeader className="bg-gradient-to-r from-gray-50 to-gray-100 border-b">
        <div className="flex items-center">
          <Stethoscope className="h-5 w-5 text-primary mr-2" />
          <CardTitle className="text-xl text-gray-800">
            Clinical Progress Record
          </CardTitle>
        </div>
        <CardDescription className="text-gray-600">
          Document treatment progress events and significant clinical
          observations
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6 pb-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="p-4 rounded-md border border-gray-100 bg-gray-50 shadow-sm">
                <div className="flex items-center mb-4">
                  <UserRound className="h-5 w-5 text-gray-500 mr-2" />
                  <h3 className="font-medium text-gray-700">
                    Patient Information
                  </h3>
                </div>

                <FormField
                  control={form.control}
                  name="patient_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-gray-700">
                        Select Patient
                      </FormLabel>
                      <Select
                        onValueChange={(value) => {
                          field.onChange(value);
                          setSelectedPatient(value);
                        }}
                        value={field.value}
                        disabled={!!patientId}
                      >
                        <FormControl>
                          <SelectTrigger className="bg-white border-gray-200">
                            <SelectValue placeholder="Select a patient" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {patients.map((patient) => (
                            <SelectItem key={patient.id} value={patient.id}>
                              {patient.name} ({patient.tb_code})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription className="text-gray-500 text-sm">
                        Select a patient to document their recovery progress
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="p-4 rounded-md border border-gray-100 bg-gray-50 shadow-sm">
                <div className="flex items-center mb-4">
                  <FileText className="h-5 w-5 text-gray-500 mr-2" />
                  <h3 className="font-medium text-gray-700">
                    Progress Event Details
                  </h3>
                </div>

                <FormField
                  control={form.control}
                  name="recovery_subject"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel className="text-gray-700">
                        Event Type
                      </FormLabel>
                      <Popover
                        open={milestoneOpen}
                        onOpenChange={setMilestoneOpen}
                      >
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              role="combobox"
                              aria-expanded={milestoneOpen}
                              className={cn(
                                "w-full justify-between bg-white border-gray-200",
                                !field.value && "text-muted-foreground"
                              )}
                            >
                              {field.value
                                ? field.value
                                : "Select a progress event or type to add a new one..."}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="p-0 w-full" align="start">
                          <Command>
                            <CommandInput
                              placeholder="Search progress events..."
                              value={milestoneSearch}
                              onValueChange={(search) => {
                                setMilestoneSearch(search);
                                // If exact match, auto-select
                                const exactMatch = milestoneOptions.find(
                                  (option) =>
                                    option.toLowerCase() ===
                                    search.toLowerCase()
                                );
                                if (exactMatch) {
                                  field.onChange(exactMatch);
                                  setMilestoneOpen(false);
                                }
                              }}
                            />
                            <CommandEmpty>
                              {milestoneSearch.trim().length > 0 ? (
                                <div className="p-2 text-sm">
                                  <p>
                                    No match found. You can add this as a custom
                                    event:
                                  </p>
                                  <Button
                                    variant="secondary"
                                    className="mt-2 w-full justify-start"
                                    onClick={() => {
                                      field.onChange(milestoneSearch.trim());
                                      // For custom events, set neutral score
                                      form.setValue("recovery_score", 0);
                                      form.setValue(
                                        "recovery_trend",
                                        "neutral"
                                      );
                                      setMilestoneOpen(false);
                                    }}
                                  >
                                    <Plus className="mr-2 h-4 w-4" /> Use "
                                    {milestoneSearch.trim()}"
                                  </Button>
                                </div>
                              ) : (
                                <div className="py-6 text-center text-sm">
                                  No progress events found.
                                </div>
                              )}
                            </CommandEmpty>
                            <CommandList className="max-h-[300px]">
                              <CommandGroup heading="Positive Events">
                                {filteredMilestones
                                  .filter(
                                    (option) =>
                                      MILESTONE_OPTIONS_WITH_DESCRIPTIONS[
                                        option
                                      ]?.type === "positive"
                                  )
                                  .map((option) => (
                                    <CommandItem
                                      key={option}
                                      value={option}
                                      onSelect={() => {
                                        field.onChange(option);
                                        setMilestoneOpen(false);
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          field.value === option
                                            ? "opacity-100"
                                            : "opacity-0"
                                        )}
                                      />
                                      <Sparkles className="mr-2 h-4 w-4 text-emerald-500" />
                                      {option}
                                      <Badge className="ml-2 bg-emerald-100 text-emerald-800 border-emerald-200">
                                        +
                                        {
                                          MILESTONE_OPTIONS_WITH_DESCRIPTIONS[
                                            option
                                          ]?.defaultScore
                                        }
                                      </Badge>
                                    </CommandItem>
                                  ))}
                              </CommandGroup>
                              <CommandGroup heading="Negative Events">
                                {filteredMilestones
                                  .filter(
                                    (option) =>
                                      MILESTONE_OPTIONS_WITH_DESCRIPTIONS[
                                        option
                                      ]?.type === "negative"
                                  )
                                  .map((option) => (
                                    <CommandItem
                                      key={option}
                                      value={option}
                                      onSelect={() => {
                                        field.onChange(option);
                                        setMilestoneOpen(false);
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          field.value === option
                                            ? "opacity-100"
                                            : "opacity-0"
                                        )}
                                      />
                                      <AlertTriangle className="mr-2 h-4 w-4 text-amber-500" />
                                      {option}
                                      <Badge className="ml-2 bg-amber-100 text-amber-800 border-amber-200">
                                        {
                                          MILESTONE_OPTIONS_WITH_DESCRIPTIONS[
                                            option
                                          ]?.defaultScore
                                        }
                                      </Badge>
                                    </CommandItem>
                                  ))}
                              </CommandGroup>
                              <CommandGroup heading="Neutral Events">
                                {filteredMilestones
                                  .filter(
                                    (option) =>
                                      MILESTONE_OPTIONS_WITH_DESCRIPTIONS[
                                        option
                                      ]?.type === "neutral"
                                  )
                                  .map((option) => (
                                    <CommandItem
                                      key={option}
                                      value={option}
                                      onSelect={() => {
                                        field.onChange(option);
                                        setMilestoneOpen(false);
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          field.value === option
                                            ? "opacity-100"
                                            : "opacity-0"
                                        )}
                                      />
                                      <CircleDashed className="mr-2 h-4 w-4 text-blue-500" />
                                      {option}
                                      <Badge className="ml-2 bg-blue-100 text-blue-800 border-blue-200">
                                        {
                                          MILESTONE_OPTIONS_WITH_DESCRIPTIONS[
                                            option
                                          ]?.defaultScore
                                        }
                                      </Badge>
                                    </CommandItem>
                                  ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                      {selectedSubject && (
                        <div className="mt-2 flex items-center space-x-2">
                          {React.createElement(
                            getEventTypeBadge(selectedSubject).icon,
                            {
                              className: `h-4 w-4 ${
                                eventType === "positive"
                                  ? "text-emerald-500"
                                  : eventType === "negative"
                                  ? "text-amber-500"
                                  : "text-blue-500"
                              }`,
                            }
                          )}
                          <Badge
                            variant="outline"
                            className={getEventTypeBadge(selectedSubject).color}
                          >
                            {getEventTypeBadge(selectedSubject).label}
                          </Badge>
                        </div>
                      )}
                      <FormDescription className="text-gray-500 text-sm mt-2">
                        Select an event type to automatically set the progress
                        impact score
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="recovery_description"
                  render={({ field }) => (
                    <FormItem className="mt-4">
                      <FormLabel className="text-gray-700">
                        Clinical Notes
                        {form.watch("recovery_subject") &&
                          MILESTONE_OPTIONS_WITH_DESCRIPTIONS[
                            form.watch("recovery_subject")
                          ] && (
                            <span className="ml-2 text-xs text-muted-foreground font-normal">
                              (Auto-populated - you can edit)
                            </span>
                          )}
                      </FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Provide detailed clinical observations about the patient's progress or setbacks"
                          className="min-h-[120px] bg-white border-gray-200"
                          {...field}
                        />
                      </FormControl>
                      <FormDescription className="text-gray-500 text-sm">
                        Include relevant medical context and observations
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {selectedSubject && (
                <div className="p-4 rounded-md border border-gray-100 bg-gray-50 shadow-sm">
                  <div className="flex items-center mb-4">
                    <Activity className="h-5 w-5 text-gray-500 mr-2" />
                    <h3 className="font-medium text-gray-700">
                      Progress Assessment
                    </h3>
                    <Badge
                      variant="outline"
                      className="ml-2 text-xs bg-blue-50 text-blue-700 border-blue-200"
                    >
                      Automatic
                    </Badge>
                  </div>

                  <FormField
                    control={form.control}
                    name="recovery_score"
                    render={({ field }) => (
                      <FormItem>
                        <div className="text-center mb-2">
                          <Badge
                            className={`${
                              getTrendBadge(field.value).color
                            } px-3 py-1 text-sm`}
                          >
                            {getTrendBadge(field.value).label}
                          </Badge>
                        </div>

                        <FormControl>
                          <ProgressGauge score={field.value} />
                        </FormControl>

                        <div className="text-center">
                          <FormDescription className="text-gray-500 text-sm mt-2">
                            This score is automatically calculated based on the
                            selected event type
                          </FormDescription>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}

              <Button
                type="submit"
                className={`w-full ${
                  eventType === "positive"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : eventType === "negative"
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-primary hover:bg-primary/90"
                } text-white font-medium py-2.5`}
                disabled={loading}
              >
                {loading
                  ? "Submitting..."
                  : `Record ${
                      eventType
                        ? `${
                            eventType.charAt(0).toUpperCase() +
                            eventType.slice(1)
                          } Event`
                        : "Progress Event"
                    }`}
              </Button>
            </form>
          </Form>

          {/* Preview section */}
          <div className="hidden lg:block">
            <div className="border-b pb-2 mb-4">
              <div className="flex items-center">
                <FileText className="h-5 w-5 text-gray-500 mr-2" />
                <h3 className="font-medium text-gray-700">
                  Clinical Record Preview
                </h3>
              </div>
              <p className="text-sm text-gray-500 mt-1">
                View how this entry will appear in the patient timeline
              </p>
            </div>

            <div className="relative">
              {/* Timeline vertical line */}
              <div className="absolute left-16 top-0 bottom-0 w-1 bg-gray-200 rounded-full"></div>

              <div className="flex items-start mb-4 relative">
                {/* Timeline node */}
                <div className="absolute left-16 transform -translate-x-1/2 z-10">
                  {form.watch("recovery_subject") ? (
                    <div
                      className={`rounded-full p-2 ${
                        form.watch("recovery_score") > 0
                          ? "bg-emerald-100"
                          : form.watch("recovery_score") < 0
                          ? "bg-amber-100"
                          : "bg-blue-100"
                      }`}
                    >
                      {React.createElement(
                        form.watch("recovery_score") > 0
                          ? TrendingUp
                          : form.watch("recovery_score") < 0
                          ? TrendingDown
                          : Activity,
                        {
                          className: `h-5 w-5 ${
                            form.watch("recovery_score") > 0
                              ? "text-emerald-600"
                              : form.watch("recovery_score") < 0
                              ? "text-amber-600"
                              : "text-blue-600"
                          }`,
                        }
                      )}
                    </div>
                  ) : (
                    <div className="rounded-full p-2 bg-gray-100">
                      <Milestone className="h-5 w-5 text-gray-400" />
                    </div>
                  )}
                </div>

                {/* Content card */}
                <div className="ml-24 w-full">
                  <Card
                    className={`overflow-hidden border-l-4 shadow-sm ${
                      form.watch("recovery_score") > 0
                        ? "border-l-emerald-500"
                        : form.watch("recovery_score") < 0
                        ? "border-l-amber-500"
                        : "border-l-blue-500"
                    }`}
                  >
                    <CardContent className="pt-4 pb-3">
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <h3 className="font-medium text-lg mb-1">
                            {form.watch("recovery_subject") ||
                              "Progress Event Title"}
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            <CalendarIcon className="inline h-3 w-3 mr-1" />
                            <span>{format(new Date(), "MMM d, yyyy")}</span>
                          </p>
                        </div>
                        <Badge
                          className={`ml-2 ${
                            getTrendBadge(form.watch("recovery_score") || 0)
                              .color
                          }`}
                        >
                          {
                            getTrendBadge(form.watch("recovery_score") || 0)
                              .label
                          }
                        </Badge>
                      </div>
                      <p className="text-sm my-2">
                        {form.watch("recovery_description") ||
                          (form.watch("recovery_subject") &&
                            MILESTONE_OPTIONS_WITH_DESCRIPTIONS[
                              form.watch("recovery_subject")
                            ]?.description) ||
                          "Enter clinical notes for this progress event..."}
                      </p>
                      <div className="flex items-center justify-between text-sm mt-3 pt-2 border-t">
                        <span className="text-gray-500">Progress Impact: </span>
                        <div className="flex items-center">
                          {form.watch("recovery_score") > 0 && (
                            <TrendingUp className="h-4 w-4 text-emerald-500 mr-1" />
                          )}
                          {form.watch("recovery_score") < 0 && (
                            <TrendingDown className="h-4 w-4 text-amber-500 mr-1" />
                          )}
                          {form.watch("recovery_score") === 0 && (
                            <Activity className="h-4 w-4 text-blue-500 mr-1" />
                          )}
                          <span className="font-medium">
                            {form.watch("recovery_score") > 0 && "+"}
                            {form.watch("recovery_score") || 0}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>

              <div className="mt-8 text-center text-muted-foreground text-sm">
                <p>
                  This preview shows how your entry will appear in the patient's
                  timeline.
                </p>
                <p className="mt-1">
                  Complete the form to see the full preview.
                </p>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
      <CardFooter className="bg-gray-50 border-t p-4">
        <div className="w-full text-center text-xs text-gray-500">
          Treatment progress events are automatically logged to the patient's
          treatment timeline and contribute to recovery metrics
        </div>
      </CardFooter>
    </Card>
  );
};

export default MilestoneForm;
