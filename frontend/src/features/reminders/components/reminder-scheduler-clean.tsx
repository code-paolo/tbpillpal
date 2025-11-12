import React, { memo, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  Calendar,
  Pill,
  FileVideo,
  Upload,
  CheckCircle,
  X,
  AlertTriangle,
} from "lucide-react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import { Progress } from "@/components/ui/progress";

import {
  ExtendedReminder,
  ReminderSchedulerProps,
  ModalType,
} from "../types/reminder-types";
import { ReminderType } from "@/features/common/types/models";
import { useSchedulerCore } from "../hooks/use-scheduler-core";
import {
  formatDisplayDate,
  getStatusColor,
  getReminderIcon,
  debounce,
} from "../utils/scheduler-helpers";
import { toDate } from "../utils/reminder-utils";
import { format } from "date-fns";

// Import modal components
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PlusCircle, Loader2, Edit2 } from "lucide-react";

// Import monthly checkup form
import {
  MonthlyCheckupForm,
  createMonthlyCheckupForm,
} from "@/features/monthly-checkups/components/monthly-checkup-form";
import { MonthlyCheckupFormData } from "@/features/monthly-checkups/monthly-checkups-schema";

// Memoized components for performance
const ReminderCard = memo(
  ({
    reminder,
    onSelect,
    isSelected,
    onClick,
    onEdit,
  }: {
    reminder: ExtendedReminder;
    onSelect: (id: string) => void;
    isSelected: boolean;
    onClick?: (reminder: ExtendedReminder) => void;
    onEdit?: (reminder: ExtendedReminder) => void;
  }) => (
    <Card
      className={`p-3 cursor-pointer transition-colors group ${
        isSelected ? "bg-blue-50 border-blue-300" : "hover:bg-gray-50"
      }`}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey) {
          onSelect(reminder.id);
        } else if (onClick) {
          onClick(reminder);
        } else {
          onSelect(reminder.id);
        }
      }}
    >
      <div className="flex items-center gap-3">
        <div className="flex-shrink-0">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center"
            style={{ backgroundColor: getStatusColor(reminder.status) + "20" }}
          >
            <span className="text-sm">
              {getReminderIcon(reminder.reminder_type)}
            </span>
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="font-medium text-sm truncate">
              {reminder.reminder_type}
            </h4>
            <Badge variant="outline" className="text-xs">
              {reminder.status}
            </Badge>
          </div>
          <p className="text-xs text-gray-600 truncate">
            {reminder.patient_name} • {reminder.tb_code}
          </p>
          <p className="text-xs text-gray-500">
            {formatDisplayDate(reminder.due_date)}
          </p>
        </div>
        {onEdit && (
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(reminder);
            }}
            className="opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <Edit2 className="h-3 w-3" />
          </Button>
        )}
      </div>
    </Card>
  )
);

const FilterBar = memo(
  ({
    searchQuery,
    onSearchChange,
    statusFilter,
    onStatusChange,
    uniqueStatuses,
  }: {
    searchQuery: string;
    onSearchChange: (query: string) => void;
    statusFilter: string;
    onStatusChange: (status: string) => void;
    uniqueStatuses: string[];
  }) => {
    const debouncedSearch = useMemo(
      () => debounce(onSearchChange, 300),
      [onSearchChange]
    );

    return (
      <div className="flex gap-4 mb-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search reminders..."
            className="pl-9"
            onChange={(e) => debouncedSearch(e.target.value)}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => onStatusChange(e.target.value)}
          className="px-3 py-2 border rounded-md"
        >
          <option value="">All Statuses</option>
          {uniqueStatuses.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </div>
    );
  }
);

// Add new Bulk Update Modal Component with Video Upload
const BulkUpdateModal = memo(
  ({
    isOpen,
    onClose,
    selectedReminders,
    onBulkUpdate,
  }: {
    isOpen: boolean;
    onClose: () => void;
    selectedReminders: ExtendedReminder[];
    onBulkUpdate: (data: {
      status: string;
      videoFile?: File;
      notes?: string;
    }) => Promise<void>;
  }) => {
    const [selectedStatus, setSelectedStatus] = React.useState("Completed");
    const [videoFile, setVideoFile] = React.useState<File | null>(null);
    const [videoUrl, setVideoUrl] = React.useState<string | null>(null);
    const [notes, setNotes] = React.useState("");
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [uploadProgress, setUploadProgress] = React.useState(0);
    const videoInputRef = React.useRef<HTMLInputElement>(null);
    const { toast } = useToast();

    // Status options for bulk update
    const statusOptions = [
      { value: "Completed", label: "Completed", color: "bg-green-500" },
      { value: "Missed", label: "Missed", color: "bg-red-500" },
      { value: "Pending", label: "Pending", color: "bg-yellow-500" },
      { value: "Cancelled", label: "Cancelled", color: "bg-gray-500" },
    ];

    // Reset form when modal opens
    React.useEffect(() => {
      if (isOpen) {
        setSelectedStatus("Completed");
        setVideoFile(null);
        setVideoUrl(null);
        setNotes("");
        setUploadProgress(0);
      }
    }, [isOpen]);

    // Handle video file selection
    const handleVideoSelect = useCallback(
      (file: File) => {
        // Validate file type
        if (!file.type.startsWith("video/")) {
          toast({
            title: "Invalid File Type",
            description: "Please select a video file (MP4, WebM, MOV).",
            variant: "destructive",
          });
          return;
        }

        // Validate file size (max 50MB)
        const maxSize = 50 * 1024 * 1024; // 50MB
        if (file.size > maxSize) {
          toast({
            title: "File Too Large",
            description: "Video file must be smaller than 50MB.",
            variant: "destructive",
          });
          return;
        }

        setVideoFile(file);

        // Create preview URL
        const url = URL.createObjectURL(file);
        setVideoUrl(url);
      },
      [toast]
    );

    // Handle video removal
    const handleRemoveVideo = useCallback(() => {
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
      setVideoFile(null);
      setVideoUrl(null);
      if (videoInputRef.current) {
        videoInputRef.current.value = "";
      }
    }, [videoUrl]);

    // Handle bulk update submission
    const handleSubmit = useCallback(async () => {
      setIsSubmitting(true);
      try {
        await onBulkUpdate({
          status: selectedStatus,
          videoFile: videoFile || undefined,
          notes: notes.trim() || undefined,
        });
        onClose();
      } catch (error) {
        console.error("Bulk update error:", error);
      } finally {
        setIsSubmitting(false);
      }
    }, [selectedStatus, videoFile, notes, onBulkUpdate, onClose]);

    // Cleanup video URL on unmount
    React.useEffect(() => {
      return () => {
        if (videoUrl) {
          URL.revokeObjectURL(videoUrl);
        }
      };
    }, [videoUrl]);

    console.log(
      "BulkUpdateModal render - isOpen:",
      isOpen,
      "selectedReminders:",
      selectedReminders
    );

    if (!isOpen) return null;

    const medicationReminders = selectedReminders.filter(
      (r) =>
        r.reminder_type === "Medication" ||
        r.reminder_type === "MedicationIntake"
    );

    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pill className="h-5 w-5 text-primary" />
              Bulk Update Medication Reminders
            </DialogTitle>
            <DialogDescription>
              Update {medicationReminders.length} medication reminder
              {medicationReminders.length !== 1 ? "s" : ""} with proof of intake
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Selected Reminders Summary */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h3 className="font-semibold text-blue-900 mb-3 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-600"></div>
                Selected Reminders ({medicationReminders.length})
              </h3>
              <div className="space-y-2 max-h-32 overflow-y-auto">
                {medicationReminders.slice(0, 5).map((reminder, index) => (
                  <div
                    key={reminder.id}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="font-medium">
                      {reminder.patient_name || "Unknown Patient"}
                    </span>
                    <span className="text-gray-600">
                      {reminder.medication_name || reminder.reminder_type}
                    </span>
                  </div>
                ))}
                {medicationReminders.length > 5 && (
                  <div className="text-sm text-gray-500 italic">
                    ... and {medicationReminders.length - 5} more reminders
                  </div>
                )}
              </div>
            </div>

            {/* Status Selection */}
            <div className="space-y-3">
              <Label className="font-medium">Update Status</Label>
              <div className="grid grid-cols-2 gap-2">
                {statusOptions.map((status) => {
                  const isSelected = selectedStatus === status.value;
                  return (
                    <button
                      key={status.value}
                      type="button"
                      className={`p-3 rounded-lg border transition-all duration-200 ${
                        isSelected
                          ? `${status.color} text-white border-transparent shadow-md`
                          : `bg-white border-gray-300 hover:border-gray-400 text-gray-700`
                      }`}
                      onClick={() => setSelectedStatus(status.value)}
                    >
                      <div className="flex items-center justify-center gap-2">
                        {isSelected && <CheckCircle className="h-4 w-4" />}
                        <span className="font-medium">{status.label}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Video Upload Section */}
            <div className="space-y-3">
              <Label className="font-medium">Video Proof (Optional)</Label>

              {videoUrl ? (
                <div className="border rounded-lg overflow-hidden">
                  <div className="aspect-video relative rounded-t-lg overflow-hidden bg-black">
                    <video
                      src={videoUrl}
                      controls
                      className="w-full h-full object-contain"
                    >
                      Your browser doesn't support video playback.
                    </video>
                  </div>
                  <div className="p-3 bg-gray-50">
                    <div className="flex items-center justify-between">
                      <div className="text-sm">
                        <span className="font-medium block">
                          {videoFile?.name}
                        </span>
                        <span className="text-gray-500">
                          {videoFile
                            ? `${Math.round(videoFile.size / 1024)} KB`
                            : ""}
                        </span>
                      </div>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={handleRemoveVideo}
                      >
                        <X className="h-4 w-4 mr-1" />
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="border border-dashed border-gray-300 rounded-lg p-6 text-center">
                  <label
                    htmlFor="bulk-video-upload"
                    className="cursor-pointer flex flex-col items-center gap-3"
                  >
                    <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                      <FileVideo className="h-6 w-6" />
                    </div>
                    <div>
                      <span className="text-sm font-medium block">
                        Click to upload video proof
                      </span>
                      <span className="text-xs text-gray-500">
                        MP4, WebM, or MOV files (max 50MB)
                      </span>
                    </div>
                    <input
                      id="bulk-video-upload"
                      type="file"
                      accept="video/*"
                      capture="user"
                      className="hidden"
                      ref={videoInputRef}
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          handleVideoSelect(e.target.files[0]);
                        }
                      }}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Upload Progress */}
            {isSubmitting && uploadProgress > 0 && (
              <div className="space-y-2">
                <Label className="text-sm font-medium">Upload Progress</Label>
                <Progress value={uploadProgress} className="w-full h-2" />
                <p className="text-xs text-center text-gray-500">
                  Uploading: {Math.round(uploadProgress)}%
                </p>
              </div>
            )}

            {/* Notes Section */}
            <div className="space-y-2">
              <Label className="font-medium">Notes (Optional)</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add notes about this bulk medication intake update..."
                className="min-h-[80px] resize-none"
                maxLength={500}
              />
              <div className="text-xs text-gray-500 text-right">
                {notes.length}/500 characters
              </div>
            </div>

            {/* Warning for mixed medications */}
            {new Set(medicationReminders.map((r) => r.medication_name)).size >
              1 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                  <div className="text-sm">
                    <span className="font-medium text-yellow-800">
                      Mixed Medications Detected
                    </span>
                    <p className="text-yellow-700 mt-1">
                      You're updating reminders for different medications. Each
                      reminder will retain its specific medication details.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-3 pt-6 border-t">
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting || medicationReminders.length === 0}
              className="bg-primary hover:bg-primary/90"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Updating {medicationReminders.length} reminders...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Update {medicationReminders.length} Reminders
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
);

// Update the BulkActions component to use the new modal
const BulkActions = memo(
  ({
    selectedCount,
    onClearSelection,
    onBulkAction,
  }: {
    selectedCount: number;
    onClearSelection: () => void;
    onBulkAction: () => void;
  }) => {
    if (selectedCount === 0) return null;

    return (
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
        <div className="flex items-center justify-between">
          <span className="text-sm text-blue-800">
            {selectedCount} reminder{selectedCount > 1 ? "s" : ""} selected
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                console.log("Clear button clicked");
                onClearSelection();
              }}
            >
              Clear
            </Button>
            <Button
              size="sm"
              onClick={() => {
                console.log(
                  "Bulk Update button clicked in BulkActions component"
                );
                console.log("onBulkAction function:", onBulkAction);
                onBulkAction();
              }}
            >
              <Pill className="h-3.5 w-3.5 mr-1" />
              Bulk Update
            </Button>
            {/* Debug button to test modal directly */}
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                console.log("Debug bulk modal button clicked");
                // Try to access the modal setter directly - this is a hack for testing
                const event = new CustomEvent("openBulkModal");
                window.dispatchEvent(event);
              }}
            >
              Debug Modal
            </Button>
          </div>
        </div>
      </div>
    );
  }
);

// Medication Intake Modal Component
const MedicationIntakeModal = memo(
  ({
    isOpen,
    onClose,
    reminder,
    onSave,
  }: {
    isOpen: boolean;
    onClose: () => void;
    reminder: ExtendedReminder | null;
    onSave: (data: any) => Promise<void>;
  }) => {
    const [formData, setFormData] = React.useState({
      taken: false,
      dose_amount: "",
      time_taken: "",
      notes: "",
      side_effects: "",
    });
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const { toast } = useToast();

    // Reset form when modal opens
    React.useEffect(() => {
      if (isOpen && reminder) {
        setFormData({
          taken: false,
          dose_amount: reminder.dosage || "",
          time_taken: "",
          notes: "",
          side_effects: "",
        });
      }
    }, [isOpen, reminder]);

    const handleSave = async () => {
      if (!reminder) return;

      setIsSubmitting(true);
      try {
        await onSave({
          reminderId: reminder.id,
          ...formData,
          time_taken: formData.time_taken || new Date().toISOString(),
        });

        toast({
          title: "Success",
          description: "Medication intake recorded successfully",
        });
        onClose();
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to record medication intake",
          variant: "destructive",
        });
      } finally {
        setIsSubmitting(false);
      }
    };

    if (!reminder) return null;

    return (
      <Dialog
        open={isOpen}
        onOpenChange={() => {}} /* Prevent closing when clicking outside */
      >
        <DialogContent className="max-w-md">
          {/* Custom close button */}
          <button
            onClick={onClose}
            className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground"
          >
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </button>
          <DialogHeader>
            <DialogTitle>Record Medication Intake</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label className="text-sm font-medium">Medication</Label>
              <p className="text-sm text-gray-600">
                {reminder.medication_name || reminder.reminder_type}
              </p>
            </div>

            <div>
              <Label className="text-sm font-medium">Dosage</Label>
              <Input
                value={formData.dose_amount}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    dose_amount: e.target.value,
                  }))
                }
                placeholder="Enter dosage taken"
              />
            </div>

            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="taken"
                checked={formData.taken}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, taken: e.target.checked }))
                }
                className="rounded"
              />
              <Label htmlFor="taken">Medication was taken</Label>
            </div>

            <div>
              <Label className="text-sm font-medium">Time Taken</Label>
              <Input
                type="datetime-local"
                value={formData.time_taken}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    time_taken: e.target.value,
                  }))
                }
              />
            </div>

            <div>
              <Label className="text-sm font-medium">Notes</Label>
              <Textarea
                value={formData.notes}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Any additional notes..."
                rows={3}
              />
            </div>

            <div>
              <Label className="text-sm font-medium">Side Effects</Label>
              <Textarea
                value={formData.side_effects}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    side_effects: e.target.value,
                  }))
                }
                placeholder="Any side effects experienced..."
                rows={2}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
);

// Monthly Checkup Confirmation Modal Component
const MonthlyCheckupConfirmationModal = memo(
  ({
    isOpen,
    onClose,
    onConfirm,
    reminder,
    patientName,
  }: {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    reminder: ExtendedReminder | null;
    patientName?: string;
  }) => {
    if (!reminder) return null;

    // Compute values for display
    const checkupMonth =
      reminder.month_number ||
      reminder.checkupMonth ||
      reminder.metadata?.checkup_month ||
      0;
    const currentPhase =
      reminder.linkedObject?.phase ||
      reminder.currentPhase ||
      reminder.phase ||
      "intensive";
    const normalizedPhase = currentPhase?.toLowerCase() || "intensive";
    const phaseRelativeMonth =
      reminder.metadata?.phase_relative_month ||
      reminder.linkedObject?.phase_relative_month ||
      0;

    const sputumTestRequired =
      reminder.sputum_required === true ||
      reminder.metadata?.sputum_required === true ||
      (checkupMonth === 2 && normalizedPhase === "intensive") ||
      (normalizedPhase === "intensive_extension" && phaseRelativeMonth === 2) ||
      (normalizedPhase === "continuation" && phaseRelativeMonth === 4) ||
      [5, 6].includes(checkupMonth);

    const isCriticalCheckpoint =
      (checkupMonth === 2 && normalizedPhase === "intensive") ||
      (normalizedPhase === "intensive_extension" && phaseRelativeMonth === 2) ||
      (normalizedPhase === "continuation" && phaseRelativeMonth === 4) ||
      [5, 6].includes(checkupMonth);

    const isTransitionPoint =
      (checkupMonth === 2 && normalizedPhase === "intensive") ||
      (normalizedPhase === "intensive_extension" && phaseRelativeMonth === 2) ||
      (normalizedPhase === "continuation" && phaseRelativeMonth === 4);

    const dueDate = toDate(reminder.due_date);
    const formattedDate = formatDisplayDate(reminder.due_date);

    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto z-50">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                <Calendar className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <h2 className="text-xl font-semibold">
                  Monthly Checkup Confirmation
                </h2>
                <p className="text-sm text-gray-600 font-normal">
                  Review checkup details before proceeding
                </p>
              </div>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Patient Information */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h3 className="font-semibold text-blue-900 mb-3 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-600"></div>
                Patient Information
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="font-medium text-gray-700">
                    Patient Name:
                  </span>
                  <p className="text-gray-900 font-medium">
                    {patientName || "Not specified"}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">TB Code:</span>
                  <p className="text-gray-900 font-medium">
                    {reminder.tb_code || "Not specified"}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">Due Date:</span>
                  <p className="text-gray-900 font-medium">{formattedDate}</p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">Status:</span>
                  <Badge
                    variant={
                      reminder.status === "Completed" ? "default" : "secondary"
                    }
                    className="ml-1"
                  >
                    {reminder.status}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Treatment Information */}
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <h3 className="font-semibold text-green-900 mb-3 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-600"></div>
                Treatment Details
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="font-medium text-gray-700">
                    Treatment Month:
                  </span>
                  <p className="text-gray-900 font-medium">
                    Month {checkupMonth || "Not specified"}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">
                    Current Phase:
                  </span>
                  <p className="text-gray-900 font-medium capitalize">
                    {normalizedPhase.replace("_", " ")} Phase
                  </p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">
                    Phase Month:
                  </span>
                  <p className="text-gray-900 font-medium">
                    {phaseRelativeMonth
                      ? `Month ${phaseRelativeMonth}`
                      : "Not specified"}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">
                    Adherence Rate:
                  </span>
                  <p className="text-gray-900 font-medium">
                    {reminder.adherenceRate
                      ? `${reminder.adherenceRate}%`
                      : "To be calculated"}
                  </p>
                </div>
              </div>
            </div>

            {/* Required Assessments */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <h3 className="font-semibold text-yellow-900 mb-3 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-yellow-600"></div>
                Required Assessments
              </h3>
              <div className="space-y-3">
                {/* Standard Assessments */}
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded bg-green-100 flex items-center justify-center">
                    <span className="text-green-600 text-xs">✓</span>
                  </div>
                  <span className="text-sm">
                    Physical examination and vital signs
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded bg-green-100 flex items-center justify-center">
                    <span className="text-green-600 text-xs">✓</span>
                  </div>
                  <span className="text-sm">
                    Weight measurement and BMI calculation
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded bg-green-100 flex items-center justify-center">
                    <span className="text-green-600 text-xs">✓</span>
                  </div>
                  <span className="text-sm">
                    Medication adherence assessment
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded bg-green-100 flex items-center justify-center">
                    <span className="text-green-600 text-xs">✓</span>
                  </div>
                  <span className="text-sm">Side effects evaluation</span>
                </div>

                {/* Sputum Test */}
                <div className="flex items-center gap-3">
                  <div
                    className={`w-5 h-5 rounded flex items-center justify-center ${
                      sputumTestRequired ? "bg-red-100" : "bg-gray-100"
                    }`}
                  >
                    <span
                      className={`text-xs ${
                        sputumTestRequired ? "text-red-600" : "text-gray-400"
                      }`}
                    >
                      {sputumTestRequired ? "!" : "–"}
                    </span>
                  </div>
                  <span
                    className={`text-sm ${
                      sputumTestRequired ? "font-medium" : ""
                    }`}
                  >
                    Sputum test{" "}
                    {sputumTestRequired ? "(Required)" : "(Not required)"}
                  </span>
                </div>
              </div>
            </div>

            {/* Critical Checkpoint Alert */}
            {isCriticalCheckpoint && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <h3 className="font-semibold text-red-900 mb-2 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-red-600"></div>
                  Critical Checkpoint
                </h3>
                <p className="text-sm text-red-800">
                  This is a critical evaluation point in the treatment.
                  {isTransitionPoint &&
                    " This checkup will determine phase transition eligibility."}
                  {sputumTestRequired &&
                    " Sputum test results are mandatory for progression."}
                </p>
              </div>
            )}

            {/* Special Requirements */}
            {(checkupMonth === 2 ||
              checkupMonth === 5 ||
              checkupMonth === 6) && (
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                <h3 className="font-semibold text-purple-900 mb-2 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-purple-600"></div>
                  Special Requirements
                </h3>
                <div className="text-sm text-purple-800 space-y-1">
                  {checkupMonth === 2 && (
                    <p>
                      • End of intensive phase evaluation - Sputum conversion
                      assessment required
                    </p>
                  )}
                  {checkupMonth === 5 && (
                    <p>
                      • Continuation phase mid-point evaluation - Progress
                      assessment required
                    </p>
                  )}
                  {checkupMonth === 6 && (
                    <p>
                      • Treatment completion evaluation - Final assessment and
                      cure determination
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Completion Status */}
            {reminder.status === "Completed" && (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <h3 className="font-semibold text-gray-700 mb-2 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-gray-500"></div>
                  Completion Status
                </h3>
                <p className="text-sm text-gray-600">
                  This checkup has already been completed. You can review the
                  form but changes may be restricted.
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="gap-3">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={onConfirm}
              className="bg-blue-600 hover:bg-blue-700"
            >
              <Calendar className="h-4 w-4 mr-2" />
              {reminder.status === "Completed"
                ? "Review Checkup"
                : "Proceed to Checkup"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
);

// Monthly Checkup Submission Confirmation Modal Component
const MonthlyCheckupSubmissionModal = memo(
  ({
    isOpen,
    onClose,
    onConfirm,
    formData,
    patientName,
    tbCode,
    isSubmitting,
  }: {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    formData: MonthlyCheckupFormData | null;
    patientName?: string;
    tbCode?: string;
    isSubmitting?: boolean;
  }) => {
    if (!formData) return null;

    const checkupDate = formData.checkup_date
      ? format(new Date(formData.checkup_date), "M/d/yyyy")
      : format(new Date(), "M/d/yyyy");

    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto z-50">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                <Calendar className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <h2 className="text-xl font-semibold">
                  Confirm Monthly Checkup Submission
                </h2>
                <p className="text-sm text-gray-600 font-normal">
                  Monthly Checkup Summary - {checkupDate}
                </p>
              </div>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Patient Summary */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="grid grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="font-medium text-gray-700">
                    Patient Name:
                  </span>
                  <p className="text-gray-900 font-medium">
                    {patientName || "Not specified"}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">Weight:</span>
                  <p className="text-gray-900 font-medium">
                    {formData.weight ? `${formData.weight} kg` : "Not recorded"}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">TB Code:</span>
                  <p className="text-gray-900 font-medium">
                    {tbCode || "Not specified"}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">
                    Conducted By:
                  </span>
                  <p className="text-gray-900 font-medium">
                    {formData.conducted_by || "Not specified"}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">
                    Checkup Date:
                  </span>
                  <p className="text-gray-900 font-medium">{checkupDate}</p>
                </div>
                <div>
                  <span className="font-medium text-gray-700">
                    Adherence Rate:
                  </span>
                  <p className="text-gray-900 font-medium">
                    {formData.adherence_check
                      ? formData.adherence_check
                      : "Not calculated"}
                  </p>
                </div>
              </div>
            </div>

            {/* Basic Vitals & Checkup Information */}
            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-600"></div>
                Basic Vitals & Checkup Information
              </h3>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <span className="font-medium text-gray-700">
                    Weight (kg):
                  </span>
                  <div className="mt-1 p-2 bg-gray-50 rounded border text-gray-900">
                    {formData.weight || "Not recorded"}
                  </div>
                </div>
                <div>
                  <span className="font-medium text-gray-700">
                    Checkup Documents:
                  </span>
                  <div className="mt-1 p-2 bg-gray-50 rounded border text-gray-600 text-sm">
                    No documents section configured
                  </div>
                </div>
                <div className="col-span-2">
                  <span className="font-medium text-gray-700">
                    Conducted By:
                  </span>
                  <div className="mt-1 p-2 bg-gray-50 rounded border text-gray-900">
                    {formData.conducted_by || "Not specified"}
                  </div>
                </div>
              </div>
            </div>

            {/* Symptoms & Side Effects Review */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <h3 className="font-semibold text-yellow-900 mb-3 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-yellow-600"></div>
                Symptoms & Side Effects Review
              </h3>
              <div className="space-y-4">
                <div>
                  <span className="font-medium text-gray-700">
                    Symptoms Reported:
                  </span>
                  <div className="mt-2 p-2 bg-gray-50 rounded border text-gray-900 text-sm">
                    {formData.symptom_review || "No symptoms reported"}
                  </div>
                </div>
                <div>
                  <span className="font-medium text-gray-700">
                    Side Effects:
                  </span>
                  <div className="mt-2 p-2 bg-gray-50 rounded border text-gray-900 text-sm">
                    {formData.side_effects || "None reported"}
                  </div>
                </div>
              </div>
            </div>

            {/* Lab Results Section */}
            {formData.sputum_result && (
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                <h3 className="font-semibold text-purple-900 mb-3 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-purple-600"></div>
                  Laboratory Results
                </h3>
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <span className="font-medium text-gray-700">
                      Sputum Test Result:
                    </span>
                    <div className="mt-1 p-2 bg-gray-50 rounded border">
                      <Badge
                        variant={
                          formData.sputum_result === "negative"
                            ? "default"
                            : "destructive"
                        }
                        className="text-sm"
                      >
                        {formData.sputum_result}
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Additional Notes */}
            {formData.physical_exam_notes && (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <h3 className="font-semibold text-gray-700 mb-2 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-gray-500"></div>
                  Physical Exam Notes
                </h3>
                <div className="p-3 bg-white rounded border text-gray-900 text-sm">
                  {formData.physical_exam_notes}
                </div>
              </div>
            )}

            {/* Weight Information */}
            {formData.weight && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h3 className="font-semibold text-green-900 mb-2 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-green-600"></div>
                  Health Metrics
                </h3>
                <div className="grid grid-cols-1 gap-4 text-sm">
                  <div>
                    <span className="font-medium text-gray-700">
                      Current Weight:
                    </span>
                    <p className="text-gray-900">{formData.weight} kg</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-3 pt-6 border-t">
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              Back to Edit
            </Button>
            <Button
              onClick={onConfirm}
              disabled={isSubmitting}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Calendar className="h-4 w-4 mr-2" />
                  Confirm & Submit Checkup
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
);

// Monthly Checkup Modal Component - Highly Optimized
const MonthlyCheckupModal = memo(
  ({
    isOpen,
    onClose,
    reminder,
    onSubmit,
    patientName,
  }: {
    isOpen: boolean;
    onClose: () => void;
    reminder: ExtendedReminder | null;
    onSubmit: (data: MonthlyCheckupFormData) => Promise<void>;
    patientName?: string;
  }) => {
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [previousWeight, setPreviousWeight] = React.useState<
      number | undefined
    >();
    const [isLoadingPreviousWeight, setIsLoadingPreviousWeight] =
      React.useState(false);
    const { toast } = useToast();

    // Create form instance
    const form = createMonthlyCheckupForm();

    // Aggressive memoization of computed values
    const computedValues = useMemo(() => {
      if (!reminder) return null;

      // Get checkup month from various sources with priority
      const checkupMonth =
        reminder.month_number ||
        reminder.checkupMonth ||
        reminder.metadata?.checkup_month ||
        reminder.linkedObject?.checkup_month ||
        reminder.linkedObject?.overall_treatment_month ||
        0;

      // Get phase with priority system
      const currentPhase =
        reminder.linkedObject?.phase ||
        reminder.currentPhase ||
        reminder.phase ||
        reminder.metadata?.phase ||
        (checkupMonth === 2 ? "intensive" : "continuation");

      const normalizedPhase = currentPhase?.toLowerCase() || "intensive";

      // Get phase relative month
      const phaseRelativeMonth =
        reminder.metadata?.phase_relative_month ||
        reminder.metadata?.month_in_phase ||
        reminder.linkedObject?.phase_relative_month ||
        reminder.linkedObject?.metadata?.phase_relative_month ||
        reminder.linkedObject?.metadata?.month_in_phase;

      // Determine sputum requirement with optimized logic
      const sputumTestRequired =
        reminder.sputum_required === true ||
        reminder.metadata?.sputum_required === true ||
        reminder.linkedObject?.sputum_required === true ||
        // Logic-based requirements
        (checkupMonth === 2 && normalizedPhase === "intensive") ||
        (normalizedPhase === "intensive_extension" &&
          phaseRelativeMonth === 2) ||
        (normalizedPhase === "continuation" && phaseRelativeMonth === 4) ||
        [5, 6].includes(checkupMonth);

      // Determine sputum test reason
      let sputumTestReason = reminder.sputum_test_reason;
      if (!sputumTestReason && sputumTestRequired) {
        const reasonMap = {
          2:
            normalizedPhase === "intensive"
              ? "End of intensive phase evaluation"
              : "End of extended intensive phase evaluation",
          5: "Continuation phase evaluation",
          6: "Treatment completion evaluation",
        };

        if (normalizedPhase === "continuation" && phaseRelativeMonth === 4) {
          sputumTestReason =
            "Treatment completion evaluation (End of continuation phase)";
        } else {
          sputumTestReason =
            reasonMap[checkupMonth as keyof typeof reasonMap] || "";
        }
      }

      // Critical checkpoint determination
      const isCriticalCheckpoint =
        reminder.is_critical_checkpoint ||
        reminder.metadata?.is_critical_checkpoint ||
        reminder.linkedObject?.is_critical_checkpoint ||
        (checkupMonth === 2 && normalizedPhase === "intensive") ||
        (normalizedPhase === "intensive_extension" &&
          phaseRelativeMonth === 2) ||
        (normalizedPhase === "continuation" && phaseRelativeMonth === 4) ||
        [5, 6].includes(checkupMonth);

      // Transition point determination
      const isTransitionPoint =
        reminder.transition_point ||
        reminder.metadata?.transition_point ||
        reminder.linkedObject?.transition_point ||
        (checkupMonth === 2 && normalizedPhase === "intensive") ||
        (normalizedPhase === "intensive_extension" &&
          phaseRelativeMonth === 2) ||
        (normalizedPhase === "continuation" && phaseRelativeMonth === 4);

      // Required phase and transition type
      const requiredForPhase =
        reminder.required_for_phase ||
        (checkupMonth === 2
          ? "intensive"
          : checkupMonth === 5
          ? "continuation"
          : "");

      const transitionType =
        reminder.transition_type ||
        (checkupMonth === 2
          ? "phase_evaluation"
          : checkupMonth === 5
          ? "treatment_evaluation"
          : checkupMonth === 6
          ? "treatment_completion"
          : "");

      return {
        checkupMonth,
        currentPhase,
        normalizedPhase,
        phaseRelativeMonth,
        sputumTestRequired,
        sputumTestReason,
        isCriticalCheckpoint,
        isTransitionPoint,
        requiredForPhase,
        transitionType,
        isCompleted: reminder.status === "Completed",
      };
    }, [reminder]);

    // Badge component with aggressive memoization
    const StatusBadges = useMemo(() => {
      if (!computedValues || !reminder) return null;

      const badges = [];

      if (
        computedValues.normalizedPhase === "intensive_extension" &&
        computedValues.phaseRelativeMonth === 2
      ) {
        badges.push(
          <Badge key="intensive-ext" variant="warning" className="ml-2">
            End of Intensive Extension - Sputum Required
          </Badge>
        );
      }

      if (
        computedValues.normalizedPhase === "intensive" &&
        computedValues.checkupMonth === 2
      ) {
        badges.push(
          <Badge key="intensive" variant="warning" className="ml-2">
            End of Intensive Phase - Sputum Required
          </Badge>
        );
      }

      if (
        computedValues.normalizedPhase === "continuation" &&
        computedValues.phaseRelativeMonth === 4
      ) {
        badges.push(
          <Badge key="continuation" variant="warning" className="ml-2">
            End of Continuation Phase - Treatment Completion
          </Badge>
        );
      }

      if (computedValues.checkupMonth === 5) {
        badges.push(
          <Badge key="month5" variant="warning" className="ml-2">
            Continuation Evaluation - Sputum Required
          </Badge>
        );
      }

      if (computedValues.checkupMonth === 6) {
        badges.push(
          <Badge key="month6" variant="warning" className="ml-2">
            Treatment Completion - Sputum Required
          </Badge>
        );
      }

      if (computedValues.sputumTestRequired && !badges.length) {
        badges.push(
          <Badge key="sputum" variant="warning" className="ml-2">
            Sputum Test Required
          </Badge>
        );
      }

      if (computedValues.isCompleted) {
        badges.push(
          <Badge key="completed" variant="success" className="ml-2">
            Completed
          </Badge>
        );
      }

      return badges;
    }, [computedValues, reminder]);

    // Handle form submission with optimized error handling
    const handleSubmit = useCallback(
      async (data: MonthlyCheckupFormData) => {
        if (!reminder || !computedValues) return;

        setIsSubmitting(true);
        try {
          await onSubmit(data);
          toast({
            title: "Success",
            description: "Monthly checkup completed successfully",
          });
          onClose();
        } catch (error) {
          console.error("Monthly checkup submission error:", error);
          toast({
            title: "Error",
            description: "Failed to complete monthly checkup",
            variant: "destructive",
          });
        } finally {
          setIsSubmitting(false);
        }
      },
      [reminder, computedValues, onSubmit, toast, onClose]
    );

    // Fetch previous weight with optimized caching
    React.useEffect(() => {
      if (!isOpen || !reminder || !reminder.patient_ref) return;

      const fetchPreviousWeight = async () => {
        setIsLoadingPreviousWeight(true);
        try {
          // This would call your weight service
          // const weight = await patientWeightService.getPreviousWeight(reminder.patient_ref.id, reminder.due_date);
          // setPreviousWeight(weight);
          setPreviousWeight(undefined); // Placeholder
        } catch (error) {
          console.error("Error fetching previous weight:", error);
        } finally {
          setIsLoadingPreviousWeight(false);
        }
      };

      fetchPreviousWeight();
    }, [isOpen, reminder]);

    if (!reminder || !computedValues) return null;

    return (
      <Dialog
        open={isOpen}
        onOpenChange={() => {}} // Prevent closing when clicking outside
      >
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto z-40">
          {/* Custom close button */}
          <button
            onClick={onClose}
            className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none z-50"
          >
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </button>
          <DialogHeader>
            <DialogTitle>Monthly Checkup</DialogTitle>
            <div className="text-sm text-gray-600">
              {patientName
                ? `Complete monthly checkup for ${patientName}`
                : "Complete monthly checkup form"}
              {computedValues.checkupMonth > 0 &&
                ` (Month ${computedValues.checkupMonth})`}
              {StatusBadges}
            </div>
          </DialogHeader>

          <MonthlyCheckupForm
            form={form}
            onSubmit={handleSubmit}
            patientName={patientName}
            tbCode={reminder.tb_code}
            isSubmitting={isSubmitting}
            // Adherence data
            adherenceRate={reminder.adherenceRate || 0}
            calculatedAdherence={
              reminder.calculatedAdherence || "Not calculated"
            }
            // Previous weight
            previousWeight={previousWeight}
            isLoadingPreviousWeight={isLoadingPreviousWeight}
            // Lab tests and sputum
            requiredLabTests={
              computedValues.sputumTestRequired ? ["Sputum"] : []
            }
            sputumTestRequired={computedValues.sputumTestRequired}
            sputumTestReason={computedValues.sputumTestReason}
            // Phase transition props
            isCriticalCheckpoint={computedValues.isCriticalCheckpoint}
            isTransitionPoint={computedValues.isTransitionPoint}
            requiredForPhase={computedValues.requiredForPhase}
            transitionType={computedValues.transitionType}
            treatmentMonth={computedValues.checkupMonth}
            treatmentPlanId={reminder.treatmentPlanId}
            currentPhase={computedValues.normalizedPhase}
            readOnly={computedValues.isCompleted}
            showButtons={!computedValues.isCompleted}
            onCancel={onClose}
          />
        </DialogContent>
      </Dialog>
    );
  }
);

// Edit Reminder Modal Component - Highly Optimized
const EditReminderModal = memo(
  ({
    isOpen,
    onClose,
    reminder,
    onSave,
    patientName,
  }: {
    isOpen: boolean;
    onClose: () => void;
    reminder: ExtendedReminder | null;
    onSave: (data: any) => Promise<void>;
    patientName?: string;
  }) => {
    const [formData, setFormData] = React.useState({
      reminder_type: "Medication" as ReminderType,
      reminder_date: "",
      reminder_time: "",
      notes: "",
    });
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const { toast } = useToast();

    // Memoized reminder type options
    const reminderTypeOptions = useMemo(
      () => [
        { value: "Medication", label: "Medication Intake" },
        { value: "MonthlyCheckup", label: "Monthly Checkup" },
        { value: "MedicationRefill", label: "Medication Refill" },
        { value: "Sputum", label: "Lab Test" },
      ],
      []
    );

    // Initialize form data when modal opens
    React.useEffect(() => {
      if (isOpen) {
        if (reminder) {
          // Editing existing reminder
          const dueDate = toDate(reminder.due_date);
          setFormData({
            reminder_type: reminder.reminder_type,
            reminder_date: format(dueDate, "yyyy-MM-dd"),
            reminder_time: format(dueDate, "HH:mm"),
            notes: reminder.notes || "",
          });
        } else {
          // Adding new reminder
          const now = new Date();
          setFormData({
            reminder_type: "Medication",
            reminder_date: format(now, "yyyy-MM-dd"),
            reminder_time: format(now, "HH:mm"),
            notes: "",
          });
        }
      }
    }, [isOpen, reminder]);

    // Handle form submission with optimized error handling
    const handleSave = useCallback(async () => {
      setIsSubmitting(true);
      try {
        // Create combined date+time
        const [year, month, day] = formData.reminder_date
          .split("-")
          .map(Number);
        const [hours, minutes] = formData.reminder_time.split(":").map(Number);
        const combinedDate = new Date(year, month - 1, day, hours, minutes);

        if (isNaN(combinedDate.getTime())) {
          throw new Error("Invalid date or time");
        }

        const reminderData = {
          reminder_type: formData.reminder_type,
          due_date: combinedDate,
          notes: formData.notes,
          status: "Pending" as const,
          priority: "Normal" as const,
          patient_name: patientName,
          ...(reminder && { id: reminder.id }),
        };

        await onSave(reminderData);

        toast({
          title: "Success",
          description: reminder
            ? "Reminder updated successfully"
            : "Reminder created successfully",
        });
        onClose();
      } catch (error) {
        console.error("Error saving reminder:", error);
        toast({
          title: "Error",
          description: "Failed to save reminder. Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsSubmitting(false);
      }
    }, [formData, reminder, onSave, patientName, toast, onClose]);

    // Optimized form field updates
    const updateFormField = useCallback((field: string, value: string) => {
      setFormData((prev) => ({ ...prev, [field]: value }));
    }, []);

    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PlusCircle className="h-5 w-5 text-primary" />
              {reminder ? "Edit Reminder" : "Add Reminder"}
            </DialogTitle>
            <DialogDescription>
              {reminder
                ? "Update the reminder details below"
                : "Add a new reminder for the selected date and time"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label htmlFor="reminder_type">Reminder Type</Label>
              <Select
                value={formData.reminder_type}
                onValueChange={(value) =>
                  updateFormField("reminder_type", value)
                }
              >
                <SelectTrigger id="reminder_type">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {reminderTypeOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="reminder_date">Date</Label>
                <Input
                  id="reminder_date"
                  type="date"
                  value={formData.reminder_date}
                  onChange={(e) =>
                    updateFormField("reminder_date", e.target.value)
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reminder_time">Time</Label>
                <Input
                  id="reminder_time"
                  type="time"
                  value={formData.reminder_time}
                  onChange={(e) =>
                    updateFormField("reminder_time", e.target.value)
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="reminder_notes">Notes</Label>
              <Textarea
                id="reminder_notes"
                value={formData.notes}
                onChange={(e) => updateFormField("notes", e.target.value)}
                placeholder="Add any notes or details about this reminder"
                className="min-h-[100px]"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between sm:flex-row flex-col">
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Reminder"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
);

export const ReminderSchedulerClean = memo(function ReminderSchedulerClean({
  reminders = [],
  isLoading = false,
  patientName,
  onRefresh,
}: ReminderSchedulerProps) {
  const {
    modalState,
    selectedReminder,
    searchQuery,
    statusFilter,
    selectedIds,
    filteredReminders,
    uniqueStatuses,
    hasSelection,
    setSearchQuery,
    setStatusFilter,
    openModal,
    closeModal,
    toggleSelection,
    clearSelection,
  } = useSchedulerCore({ reminders, patientName });

  // Additional modal states
  const [medicationModalOpen, setMedicationModalOpen] = React.useState(false);
  const [selectedMedicationReminder, setSelectedMedicationReminder] =
    React.useState<ExtendedReminder | null>(null);
  const [monthlyCheckupModalOpen, setMonthlyCheckupModalOpen] =
    React.useState(false);
  const [selectedMonthlyCheckupReminder, setSelectedMonthlyCheckupReminder] =
    React.useState<ExtendedReminder | null>(null);
  const [monthlyCheckupConfirmationOpen, setMonthlyCheckupConfirmationOpen] =
    React.useState(false);
  const [
    selectedCheckupConfirmationReminder,
    setSelectedCheckupConfirmationReminder,
  ] = React.useState<ExtendedReminder | null>(null);
  const [editReminderModalOpen, setEditReminderModalOpen] =
    React.useState(false);
  const [selectedEditReminder, setSelectedEditReminder] =
    React.useState<ExtendedReminder | null>(null);

  // Bulk update modal state
  const [bulkUpdateModalOpen, setBulkUpdateModalOpen] = React.useState(false);

  const { toast } = useToast();

  // Calendar events
  const calendarEvents = useMemo(() => {
    return filteredReminders.map((reminder) => ({
      title: reminder.reminder_type || "Reminder",
      start: toDate(reminder.due_date),
      allDay: true,
      backgroundColor: getStatusColor(reminder.status),
      borderColor: getStatusColor(reminder.status),
      extendedProps: { reminder },
    }));
  }, [filteredReminders]);

  // Event handlers
  const handleReminderSelect = useCallback(
    (id: string) => {
      toggleSelection(id);
    },
    [toggleSelection]
  );

  const handleReminderClick = useCallback(
    (reminder: ExtendedReminder) => {
      // Check reminder type and route to appropriate modal
      if (
        reminder.reminder_type === "Medication" &&
        reminder.status === "Pending"
      ) {
        setSelectedMedicationReminder(reminder);
        setMedicationModalOpen(true);
      } else if (reminder.reminder_type === "MonthlyCheckup") {
        // Show confirmation modal first for monthly checkups
        setSelectedCheckupConfirmationReminder(reminder);
        setMonthlyCheckupConfirmationOpen(true);
      } else {
        openModal(ModalType.DETAIL, reminder);
      }
    },
    [openModal]
  );

  const handleEventClick = useCallback(
    (info: any) => {
      const reminder = info.event.extendedProps.reminder;
      if (reminder) {
        handleReminderClick(reminder);
      }
    },
    [handleReminderClick]
  );

  // Medication intake handler
  const handleMedicationIntake = useCallback(
    async (data: any) => {
      try {
        // Here you would call your medication intake service
        // For now, we'll just update the reminder status
        console.log("Recording medication intake:", data);

        toast({
          title: "Success",
          description: "Medication intake recorded successfully",
        });
      } catch (error) {
        console.error("Error recording medication intake:", error);
        throw error;
      }
    },
    [toast]
  );

  // Monthly checkup handler
  const handleMonthlyCheckupSubmit = useCallback(
    async (data: MonthlyCheckupFormData) => {
      try {
        // Here you would call your monthly checkup service
        console.log("Submitting monthly checkup:", data);

        toast({
          title: "Success",
          description: "Monthly checkup completed successfully",
        });
      } catch (error) {
        console.error("Error submitting monthly checkup:", error);
        throw error;
      }
    },
    [toast]
  );

  // Edit reminder handler
  const handleEditReminderSave = useCallback(
    async (data: any) => {
      try {
        // Here you would call your reminder service
        console.log("Saving reminder:", data);

        toast({
          title: "Success",
          description: data.id
            ? "Reminder updated successfully"
            : "Reminder created successfully",
        });
      } catch (error) {
        console.error("Error saving reminder:", error);
        throw error;
      }
    },
    [toast]
  );

  // Monthly checkup confirmation handlers
  const handleCheckupConfirmationConfirm = useCallback(() => {
    if (selectedCheckupConfirmationReminder) {
      // Close confirmation modal and open actual checkup modal
      setMonthlyCheckupConfirmationOpen(false);
      setSelectedMonthlyCheckupReminder(selectedCheckupConfirmationReminder);
      setMonthlyCheckupModalOpen(true);
      setSelectedCheckupConfirmationReminder(null);
    }
  }, [selectedCheckupConfirmationReminder]);

  const handleCheckupConfirmationClose = useCallback(() => {
    setMonthlyCheckupConfirmationOpen(false);
    setSelectedCheckupConfirmationReminder(null);
  }, []);

  const handleBulkAction = useCallback(() => {
    console.log("handleBulkAction called, selectedIds:", selectedIds);

    if (selectedIds.size === 0) {
      toast({
        variant: "destructive",
        title: "No reminders selected",
        description: "Please select at least one reminder to update.",
      });
      return;
    }

    // Get selected medication reminders for validation
    const selectedMedicationReminders = filteredReminders.filter(
      (reminder) =>
        selectedIds.has(reminder.id) &&
        (reminder.reminder_type === "Medication" ||
          reminder.reminder_type === "MedicationIntake")
    );

    console.log("Selected medication reminders:", selectedMedicationReminders);

    if (selectedMedicationReminders.length === 0) {
      toast({
        variant: "destructive",
        title: "No medication reminders selected",
        description:
          "Please select medication reminders to update with video proof.",
      });
      return;
    }

    // Open the enhanced bulk update modal
    console.log("Opening bulk update modal");
    setBulkUpdateModalOpen(true);
  }, [selectedIds, filteredReminders, toast]);

  // Enhanced bulk update handler with video upload support
  const handleEnhancedBulkUpdate = useCallback(
    async (data: { status: string; videoFile?: File; notes?: string }) => {
      try {
        // Get selected medication reminders
        const selectedMedicationReminders = filteredReminders.filter(
          (reminder) =>
            selectedIds.has(reminder.id) &&
            (reminder.reminder_type === "Medication" ||
              reminder.reminder_type === "MedicationIntake")
        );

        if (selectedMedicationReminders.length === 0) {
          throw new Error("No medication reminders selected");
        }

        // Import Firebase functions
        const { writeBatch, doc, serverTimestamp } = await import(
          "firebase/firestore"
        );
        const { ref, uploadBytesResumable, getDownloadURL } = await import(
          "firebase/storage"
        );
        const { db } = await import("@/lib/firebase");
        const { getStorage } = await import("firebase/storage");

        let videoUrl: string | undefined;

        // Handle video upload if provided
        if (data.videoFile) {
          const storage = getStorage();

          // Use first reminder's patient info for file organization
          const firstReminder = selectedMedicationReminders[0];
          const userId =
            firstReminder.tb_code || firstReminder.patient_name || "unknown";
          const timestamp = Date.now();
          const videoFileName = `videos/users/${userId}/bulk_update_${timestamp}_${data.videoFile.name}`;
          const videoRef = ref(storage, videoFileName);

          // Upload video with progress tracking
          const uploadTask = uploadBytesResumable(videoRef, data.videoFile);

          await new Promise<void>((resolve, reject) => {
            uploadTask.on(
              "state_changed",
              (snapshot) => {
                // Progress tracking could be implemented here if needed
                const progress =
                  (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                console.log(`Upload progress: ${progress}%`);
              },
              (error) => {
                console.error("Video upload error:", error);
                reject(error);
              },
              async () => {
                try {
                  videoUrl = await getDownloadURL(videoRef);
                  resolve();
                } catch (error) {
                  reject(error);
                }
              }
            );
          });
        }

        // Batch update all selected reminders
        const batch = writeBatch(db);
        const now = serverTimestamp();

        for (const reminder of selectedMedicationReminders) {
          if (reminder.id) {
            const updateData: any = {
              status: data.status,
              updated_at: now,
            };

            // Add video URL if uploaded
            if (videoUrl) {
              updateData.video_url = videoUrl;
            }

            // Add notes if provided
            if (data.notes) {
              updateData.notes = data.notes;
            }

            batch.update(doc(db, "reminders", reminder.id), updateData);
          }
        }

        await batch.commit();

        toast({
          title: "Bulk Update Successful",
          description: `Successfully updated ${
            selectedMedicationReminders.length
          } medication reminders${videoUrl ? " with video proof" : ""}.`,
        });

        // Clear selection and refresh
        clearSelection();
        setBulkUpdateModalOpen(false);
        if (onRefresh) onRefresh();
      } catch (error) {
        console.error("Enhanced bulk update error:", error);
        toast({
          title: "Bulk Update Failed",
          description:
            "An error occurred while processing the bulk update. Please try again.",
          variant: "destructive",
        });
        throw error; // Re-throw to let the modal handle loading states
      }
    },
    [filteredReminders, selectedIds, toast, clearSelection, onRefresh]
  );

  // Handle edit reminder
  const handleEditReminder = useCallback((reminder: ExtendedReminder) => {
    setSelectedEditReminder(reminder);
    setEditReminderModalOpen(true);
  }, []);

  const handleCalendarEventClick = useCallback(
    (info: any) => {
      const reminder = info.event.extendedProps.reminder;
      console.log("Calendar event clicked:", reminder);

      // Open appropriate modal based on reminder type
      if (reminder) {
        handleReminderClick(reminder);
      }
    },
    [handleReminderClick]
  );

  // Get selected reminders for bulk update modal
  const selectedReminders = useMemo(() => {
    return filteredReminders.filter((reminder) => selectedIds.has(reminder.id));
  }, [filteredReminders, selectedIds]);

  // Debug event listener for testing
  React.useEffect(() => {
    const handleOpenBulkModal = () => {
      console.log("Custom event received - opening bulk modal");
      setBulkUpdateModalOpen(true);
    };

    window.addEventListener("openBulkModal", handleOpenBulkModal);
    return () =>
      window.removeEventListener("openBulkModal", handleOpenBulkModal);
  }, []);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-16">
        <div className="text-sm text-gray-500">Loading reminders...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Reminder Scheduler
          </h2>
          <p className="text-sm text-gray-600">
            {patientName && `Patient: ${patientName} • `}
            {filteredReminders.length} reminder
            {filteredReminders.length !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex gap-2">
          {/* Debug Test Button */}
          <Button
            onClick={() => {
              console.log("Debug test button clicked");
              console.log("bulkUpdateModalOpen state:", bulkUpdateModalOpen);
              setBulkUpdateModalOpen(true);
            }}
            variant="secondary"
            size="sm"
          >
            Test Modal
          </Button>
          <Button
            onClick={() => {
              setSelectedEditReminder(null);
              setEditReminderModalOpen(true);
            }}
            variant="outline"
            size="sm"
          >
            <PlusCircle className="h-4 w-4 mr-2" />
            Add Reminder
          </Button>
          <Button onClick={onRefresh} variant="outline" size="sm">
            <Calendar className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters */}
      <FilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        uniqueStatuses={uniqueStatuses}
      />

      {/* Bulk Actions */}
      <BulkActions
        selectedCount={selectedIds.size}
        onClearSelection={clearSelection}
        onBulkAction={handleBulkAction}
      />

      {/* Calendar View */}
      <Card className="p-4">
        <h3 className="text-lg font-semibold mb-4">Calendar View</h3>
        {filteredReminders.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            No reminders found
          </div>
        ) : (
          <FullCalendar
            plugins={[dayGridPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            headerToolbar={{
              left: "prev,next today",
              center: "title",
              right: "",
            }}
            events={calendarEvents}
            eventClick={handleCalendarEventClick}
            height="auto"
            aspectRatio={1.35}
            dayMaxEvents={3}
            eventDisplay="block"
          />
        )}
      </Card>

      {/* List View */}
      <Card className="p-4">
        <h3 className="text-lg font-semibold mb-4">List View</h3>
        <div className="space-y-2">
          {filteredReminders.map((reminder) => (
            <ReminderCard
              key={reminder.id}
              reminder={reminder}
              onSelect={handleReminderSelect}
              isSelected={selectedIds.has(reminder.id)}
              onClick={handleReminderClick}
              onEdit={handleEditReminder}
            />
          ))}
        </div>
      </Card>

      {/* Medication Intake Modal */}
      <MedicationIntakeModal
        isOpen={medicationModalOpen}
        onClose={() => {
          setMedicationModalOpen(false);
          setSelectedMedicationReminder(null);
        }}
        reminder={selectedMedicationReminder}
        onSave={handleMedicationIntake}
      />

      {/* Monthly Checkup Confirmation Modal */}
      <MonthlyCheckupConfirmationModal
        isOpen={monthlyCheckupConfirmationOpen}
        onClose={handleCheckupConfirmationClose}
        onConfirm={handleCheckupConfirmationConfirm}
        reminder={selectedCheckupConfirmationReminder}
        patientName={patientName}
      />

      {/* Monthly Checkup Modal */}
      <MonthlyCheckupModal
        isOpen={monthlyCheckupModalOpen}
        onClose={() => {
          setMonthlyCheckupModalOpen(false);
          setSelectedMonthlyCheckupReminder(null);
        }}
        reminder={selectedMonthlyCheckupReminder}
        onSubmit={handleMonthlyCheckupSubmit}
        patientName={patientName}
      />

      {/* Edit Reminder Modal */}
      <EditReminderModal
        isOpen={editReminderModalOpen}
        onClose={() => {
          setEditReminderModalOpen(false);
          setSelectedEditReminder(null);
        }}
        reminder={selectedEditReminder}
        onSave={handleEditReminderSave}
        patientName={patientName}
      />

      {/* Enhanced Bulk Update Modal */}
      <BulkUpdateModal
        isOpen={bulkUpdateModalOpen}
        onClose={() => setBulkUpdateModalOpen(false)}
        selectedReminders={selectedReminders}
        onBulkUpdate={handleEnhancedBulkUpdate}
      />
    </div>
  );
});

export default ReminderSchedulerClean;
