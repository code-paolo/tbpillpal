import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  User,
  Calendar,
  MessageSquare,
  Shield,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { MonitoringAlert, InterventionType } from "../patient-monitoring-types";
import { monitoringService } from "../services/monitoring-service";

interface MonitoringAlertDialogProps {
  alert: MonitoringAlert | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAlertResolved?: (alert: MonitoringAlert) => void;
}

// Define the form schema
const alertResolutionSchema = z.object({
  resolution_status: z.enum(["resolved", "in_progress", "escalated"]),
  resolution_notes: z
    .string()
    .min(10, "Resolution notes should be at least 10 characters long"),
  create_intervention: z.boolean().optional(),
  intervention_type: z
    .enum([
      "counseling",
      "home_visit",
      "medication_adjustment",
      "additional_tests",
      "specialist_referral",
      "adherence_support",
      "emergency_care",
    ] as const)
    .optional(),
});

type AlertResolutionFormValues = z.infer<typeof alertResolutionSchema>;

export function MonitoringAlertDialog({
  alert,
  open,
  onOpenChange,
  onAlertResolved,
}: MonitoringAlertDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createIntervention, setCreateIntervention] = useState(false);

  // Set up the form with default values
  const form = useForm<AlertResolutionFormValues>({
    resolver: zodResolver(alertResolutionSchema),
    defaultValues: {
      resolution_status: "resolved",
      resolution_notes: "",
      create_intervention: false,
      intervention_type: undefined,
    },
  });

  // Watch for changes to create intervention checkbox
  React.useEffect(() => {
    const subscription = form.watch((value, { name }) => {
      if (name === "create_intervention") {
        setCreateIntervention(!!value.create_intervention);
      }
    });
    return () => subscription.unsubscribe();
  }, [form.watch]);

  // Handle form submission
  const onSubmit = async (data: AlertResolutionFormValues) => {
    if (!alert) return;

    setIsSubmitting(true);
    try {
      // Update the alert status
      const updatedAlert = await monitoringService.resolveAlert(
        alert.id,
        data.resolution_status,
        data.resolution_notes
      );

      // Create an intervention if requested
      if (data.create_intervention && data.intervention_type) {
        await monitoringService.createIntervention({
          patient_id: alert.patient_id,
          tb_code: alert.tb_code,
          intervention_type: data.intervention_type,
          status: "planned",
          notes: `Intervention created from alert: ${alert.alert_type}. ${data.resolution_notes}`,
          intervention_date: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
          created_by: "current-user-id", // This should be the actual logged-in user ID
        });

        toast.success("Intervention scheduled successfully");
      }

      toast.success("Alert updated successfully");

      // Call the callback function if provided
      if (onAlertResolved) {
        onAlertResolved(updatedAlert);
      }

      // Close the dialog
      onOpenChange(false);
    } catch (error) {
      console.error("Error updating alert:", error);
      toast.error("Failed to update alert");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Render alert risk level badge
  const renderRiskLevelBadge = (
    level: "low" | "medium" | "high" | "critical"
  ) => {
    const colors = {
      low: "bg-green-100 text-green-800 border-green-300",
      medium: "bg-yellow-100 text-yellow-800 border-yellow-300",
      high: "bg-orange-100 text-orange-800 border-orange-300",
      critical: "bg-red-100 text-red-800 border-red-300",
    };

    return (
      <Badge className={`${colors[level]} border`}>
        {level.charAt(0).toUpperCase() + level.slice(1)}
      </Badge>
    );
  };

  // Format date
  const formatDate = (date: Date | null | undefined) => {
    if (!date) return "Unknown";
    return format(date, "MMM d, yyyy h:mm a");
  };

  // If no alert is provided, don't render the dialog content
  if (!alert) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Alert Details</DialogTitle>
            <DialogDescription>No alert selected</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center">
            <AlertTriangle className="h-5 w-5 mr-2 text-orange-500" />
            Alert: {alert.alert_type}
          </DialogTitle>
          <DialogDescription>
            TB Code: {alert.tb_code} • Created: {formatDate(alert.created_at)}
          </DialogDescription>
        </DialogHeader>

        {/* Alert Details Section */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h4 className="text-sm font-medium text-muted-foreground">
                Risk Level
              </h4>
              <div className="mt-1">
                {renderRiskLevelBadge(alert.risk_level)}
              </div>
            </div>
            <div>
              <h4 className="text-sm font-medium text-muted-foreground">
                Status
              </h4>
              <div className="mt-1">
                <Badge
                  className={
                    alert.status === "open"
                      ? "bg-blue-100 text-blue-800"
                      : alert.status === "in_progress"
                      ? "bg-yellow-100 text-yellow-800"
                      : alert.status === "escalated"
                      ? "bg-red-100 text-red-800"
                      : "bg-green-100 text-green-800"
                  }
                >
                  {alert.status.charAt(0).toUpperCase() + alert.status.slice(1)}
                </Badge>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium text-muted-foreground">
              Alert Details
            </h4>
            <p className="mt-1 text-sm">{alert.details}</p>
          </div>

          {/* Show alert metadata */}
          <div className="bg-gray-50 p-3 rounded-md text-xs space-y-2">
            <div className="flex items-center">
              <Calendar className="h-3.5 w-3.5 mr-2 text-gray-500" />
              <span className="text-muted-foreground">
                Created: {formatDate(alert.created_at)}
              </span>
            </div>
            {alert.assigned_to && (
              <div className="flex items-center">
                <User className="h-3.5 w-3.5 mr-2 text-gray-500" />
                <span className="text-muted-foreground">
                  Assigned to: {alert.assigned_to}
                </span>
              </div>
            )}
            {alert.status !== "open" && alert.status !== "resolved" && (
              <div className="flex items-center">
                <Clock className="h-3.5 w-3.5 mr-2 text-gray-500" />
                <span className="text-muted-foreground">
                  Last updated: {formatDate(alert.updated_at)}
                </span>
              </div>
            )}
          </div>

          <Separator />

          {/* Alert Resolution Form */}
          {alert.status !== "resolved" ? (
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-4"
              >
                <FormField
                  control={form.control}
                  name="resolution_status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Resolution Status</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                        disabled={isSubmitting}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select a status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="resolved">Resolved</SelectItem>
                          <SelectItem value="in_progress">
                            In Progress
                          </SelectItem>
                          <SelectItem value="escalated">Escalated</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        {field.value === "resolved"
                          ? "Mark this alert as completely resolved with no further actions needed."
                          : field.value === "in_progress"
                          ? "Mark this alert as being handled but not yet fully resolved."
                          : "Escalate this alert to require immediate attention from senior staff."}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="resolution_notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Resolution Notes</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Describe the actions taken or planned to address this alert..."
                          className="min-h-20"
                          {...field}
                          disabled={isSubmitting}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="create_intervention"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                      <FormControl>
                        <input
                          type="checkbox"
                          className="h-4 w-4 mt-1"
                          checked={field.value}
                          onChange={field.onChange}
                          disabled={isSubmitting}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>Create Follow-up Intervention</FormLabel>
                        <FormDescription>
                          Schedule a follow-up intervention to address the
                          underlying issues
                        </FormDescription>
                      </div>
                    </FormItem>
                  )}
                />

                {createIntervention && (
                  <FormField
                    control={form.control}
                    name="intervention_type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Intervention Type</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value}
                          disabled={isSubmitting}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select an intervention type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="counseling">
                              Counseling Session
                            </SelectItem>
                            <SelectItem value="home_visit">
                              Home Visit
                            </SelectItem>
                            <SelectItem value="medication_adjustment">
                              Medication Adjustment
                            </SelectItem>
                            <SelectItem value="additional_tests">
                              Additional Tests
                            </SelectItem>
                            <SelectItem value="specialist_referral">
                              Specialist Referral
                            </SelectItem>
                            <SelectItem value="adherence_support">
                              Adherence Support
                            </SelectItem>
                            <SelectItem value="emergency_care">
                              Emergency Care
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          The intervention will be scheduled for tomorrow with
                          details from your resolution notes
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <DialogFooter>
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => onOpenChange(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Updating
                      </>
                    ) : (
                      <>
                        {form.watch("resolution_status") === "resolved" ? (
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                        ) : form.watch("resolution_status") === "escalated" ? (
                          <Shield className="mr-2 h-4 w-4" />
                        ) : (
                          <ArrowRight className="mr-2 h-4 w-4" />
                        )}
                        {form.watch("resolution_status") === "resolved"
                          ? "Resolve Alert"
                          : form.watch("resolution_status") === "in_progress"
                          ? "Update Alert"
                          : "Escalate Alert"}
                      </>
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center">
                <CheckCircle2 className="h-5 w-5 text-green-500 mr-2" />
                <h3 className="font-medium">Alert Resolved</h3>
              </div>

              {alert.resolution_notes && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground">
                    Resolution Notes
                  </h4>
                  <p className="mt-1 text-sm">{alert.resolution_notes}</p>
                </div>
              )}

              <div className="flex items-center text-sm text-muted-foreground">
                <User className="h-4 w-4 mr-1" />
                <span>Resolved by: {alert.resolved_by || "Unknown"}</span>
                <span className="mx-2">•</span>
                <Calendar className="h-4 w-4 mr-1" />
                <span>Resolved on: {formatDate(alert.resolved_at)}</span>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
              </DialogFooter>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
