import React from "react";
import { format, isPast } from "date-fns";
import {
  CalendarIcon,
  Pill,
  Package,
  TestTube,
  AlertCircle,
  CheckCircle,
  X,
  Clock,
  AlertOctagon,
  XCircle,
  Milestone,
  ArrowRight,
  FlaskConical,
  Activity,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { ExtendedReminder } from "../types/reminder-types";
import {
  toDate,
  getReminderTypeIconName,
  formatReminderType,
  getStatusMeta,
} from "../utils/reminder-utils";

interface CalendarEventRendererProps {
  eventInfo: any;
  bulkSelectionMode?: boolean;
  selectedReminderIds?: Set<string>;
  onReminderSelect?: (reminderId: string, isSelected: boolean) => void;
}

interface PhaseTransitionMeta {
  isCritical: boolean;
  isTransitionPoint: boolean;
  phaseChangeType?: string;
  requiredForPhase?: string;
  requiresSputum?: boolean;
}

// Define type for reminder type styles
interface ReminderTypeStyle {
  topBorder: string;
  gradientFrom: string;
  gradientTo: string;
  iconBg: string;
  iconColor: string;
  borderWidth: string;
  pattern: string;
  badgeText: string;
  badgeColor: string;
  badgeBg: string;
}

// Helper function to get icon component from icon name - simplified
const getIconComponent = (
  iconName: string,
  className?: string,
  background?: string,
  color?: string
) => {
  // Simpler icon props with just color and class
  const iconProps = {
    className: className || "h-4 w-4",
    style: color ? { color } : {},
  };

  // Simple icon rendering
  switch (iconName) {
    case "pill":
      return <Pill {...iconProps} />;
    case "calendar":
      return <CalendarIcon {...iconProps} />;
    case "package":
      return <Package {...iconProps} />;
    case "test-tube":
      return <TestTube {...iconProps} />;
    case "check-circle":
      return <CheckCircle {...iconProps} />;
    case "x":
      return <X {...iconProps} />;
    case "clock":
      return <Clock {...iconProps} />;
    case "alert-octagon":
      return <AlertOctagon {...iconProps} />;
    case "x-circle":
      return <XCircle {...iconProps} />;
    case "milestone":
      return <Milestone {...iconProps} />;
    case "arrow-right":
      return <ArrowRight {...iconProps} />;
    case "flask":
      return <FlaskConical {...iconProps} />;
    case "activity":
      return <Activity {...iconProps} />;
    case "alert-circle":
    default:
      return <AlertCircle {...iconProps} />;
  }
};

// Function to detect if a reminder is a critical phase transition checkpoint
const getPhaseTransitionMeta = (
  reminder: ExtendedReminder
): PhaseTransitionMeta => {
  const isCritical = !!reminder.is_critical_checkpoint;
  const isTransitionPoint = !!reminder.transition_point;

  // Additional meta info if present
  return {
    isCritical,
    isTransitionPoint,
    phaseChangeType: reminder.transition_type,
    requiredForPhase: reminder.required_for_phase,
    requiresSputum: reminder.sputum_required,
  };
};

export function CalendarEventRenderer({
  eventInfo,
  bulkSelectionMode = false,
  selectedReminderIds = new Set(),
  onReminderSelect,
}: CalendarEventRendererProps) {
  const { event, view } = eventInfo;
  const extendedProps = event.extendedProps; // Handle holiday events with distinct styling based on type and source
  if (extendedProps?.eventType === "holiday") {
    const holiday = extendedProps.holiday;

    // Get the appropriate color for this holiday type (matching holiday-management-page.tsx)
    const getHolidayColor = (holiday: any) => {
      // National holidays (Philippine)
      if (holiday.source === "philippine" || holiday.scope === "national") {
        if (holiday.type === "regular") return "#dc2626"; // Red for regular national holidays
        if (holiday.type === "special_non_working") return "#2563eb"; // Blue for special non-working
        if (holiday.type === "special_working") return "#7c3aed"; // Purple for special working
      }

      // Regional holidays
      if (holiday.source === "regional" || holiday.scope === "regional") {
        if (holiday.type === "regular") return "#ea580c"; // Orange for regional regular
        if (holiday.type === "special_non_working") return "#0891b2"; // Cyan for regional special non-working
        if (holiday.type === "special_working") return "#9333ea"; // Violet for regional special working
        return "#f59e0b"; // Amber for other regional holidays
      }

      // Local holidays
      if (holiday.source === "local" || holiday.scope === "local") {
        if (holiday.type === "regular") return "#16a34a"; // Green for local regular
        if (holiday.type === "special_non_working") return "#059669"; // Emerald for local special non-working
        if (holiday.type === "special_working") return "#0d9488"; // Teal for local special working
        return "#10b981"; // Green for other local holidays
      }

      // Custom holidays
      if (holiday.source === "custom" || holiday.type === "custom") {
        return "#6b7280"; // Gray for custom holidays
      }

      // Default fallback
      return "#6b7280"; // Gray as default
    };

    const holidayColor = getHolidayColor(holiday);

    // Determine badge text and icon based on source and type
    let badgeText = "🇵🇭 Holiday";
    let badgeIcon = "🇵🇭";

    // National holidays (Philippine)
    if (holiday.source === "philippine" || holiday.scope === "national") {
      badgeIcon = "🇵🇭";
      if (holiday.type === "regular") {
        badgeText = "🇵🇭 National";
      } else if (holiday.type === "special_non_working") {
        badgeText = "🇵🇭 Special";
      } else if (holiday.type === "special_working") {
        badgeText = "🇵🇭 Working";
      }
    }
    // Regional holidays
    else if (holiday.source === "regional" || holiday.scope === "regional") {
      badgeIcon = "🏛️";
      if (holiday.type === "regular") {
        badgeText = "🏛️ Regional";
      } else if (holiday.type === "special_non_working") {
        badgeText = "🏛️ Regional";
      } else if (holiday.type === "special_working") {
        badgeText = "🏛️ Working";
      } else {
        badgeText = "🏛️ Regional";
      }
    }
    // Local holidays
    else if (holiday.source === "local" || holiday.scope === "local") {
      badgeIcon = "🏢";
      if (holiday.type === "regular") {
        badgeText = "🏢 Local";
      } else if (holiday.type === "special_non_working") {
        badgeText = "🏢 Local";
      } else if (holiday.type === "special_working") {
        badgeText = "🏢 Working";
      } else {
        badgeText = "🏢 Local";
      }
    }
    // Custom holidays
    else if (holiday.source === "custom" || holiday.type === "custom") {
      badgeIcon = "📅";
      badgeText = "📅 Custom";
    }

    return (
      <div
        className="relative w-full h-[72px] text-xs rounded-lg border-l-4 bg-white shadow-sm transition-all duration-200 hover:shadow-md cursor-pointer overflow-hidden"
        style={{
          borderLeftColor: holidayColor,
        }}
      >
        <div className="p-2 h-full flex flex-col justify-between">
          <div className="flex items-center gap-2">
            <div
              className="inline-flex items-center justify-center rounded-md p-1 shrink-0"
              style={{ backgroundColor: `${holidayColor}20` }}
            >
              <CalendarIcon
                className="h-3.5 w-3.5"
                style={{ color: holidayColor }}
              />
            </div>
            <span
              className="font-medium truncate text-xs"
              style={{ color: "#374151" }}
            >
              {extendedProps.holidayName}
            </span>
          </div>
          <div className="mt-auto">
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-medium"
              style={{
                backgroundColor: `${holidayColor}15`,
                color: holidayColor,
                border: `1px solid ${holidayColor}30`,
              }}
            >
              {badgeText}
            </span>
          </div>
        </div>

        {/* Left border accent */}
        <div
          className="absolute top-0 right-0 bottom-0 w-1 opacity-20"
          style={{ backgroundColor: holidayColor }}
        />
      </div>
    );
  }

  // Handle reminder events
  const reminder = extendedProps as ExtendedReminder;

  if (!reminder || !reminder.reminder_type) {
    return <div className="p-1 text-xs">Invalid reminder data</div>;
  }
  const typeIconName = getReminderTypeIconName(reminder.reminder_type);
  const formattedType = formatReminderType(reminder.reminder_type);
  const shortType = formattedType.split(" ")[0];

  // Determine if the reminder is past due
  const isPastDue =
    reminder.due_date &&
    isPast(toDate(reminder.due_date)) &&
    reminder.status?.toLowerCase() === "pending";

  // Format time if available
  let timeDisplay = "";
  if (reminder.due_date) {
    const dueDate = toDate(reminder.due_date);
    if (!isNaN(dueDate.getTime())) {
      const hasTime = dueDate.getHours() !== 0 || dueDate.getMinutes() !== 0;
      if (hasTime) {
        timeDisplay = format(dueDate, "h:mm a");
      }
    }
  }

  // Check if this is a critical checkpoint or phase transition
  const phaseTransitionData = getPhaseTransitionMeta(reminder);
  const isCriticalCheckpoint = phaseTransitionData.isCritical;
  const isPhaseTransition = phaseTransitionData.isTransitionPoint;

  // Define type-specific styles with simple, distinct visuals
  const typeStyles: Record<string, ReminderTypeStyle> = {
    medication: {
      topBorder: "#6366f1", // Indigo
      gradientFrom: "#f9fafb", // Very light gray
      gradientTo: "#f9fafb",
      iconBg: "transparent",
      iconColor: "#4f46e5", // Indigo
      borderWidth: "2px",
      pattern: "pill", // Pill icon
      badgeText: "Medication",
      badgeColor: "#4f46e5", // Indigo
      badgeBg: "#f8fafc", // Very light gray/white
    },
    monthlyCheckup: {
      topBorder: "#0ea5e9", // Sky blue
      gradientFrom: "#f9fafb", // Very light gray
      gradientTo: "#f9fafb",
      iconBg: "transparent",
      iconColor: "#0284c7", // Blue
      borderWidth: "2px",
      pattern: "calendar", // Calendar icon
      badgeText: "Checkup",
      badgeColor: "#0284c7", // Blue
      badgeBg: "#f8fafc", // Very light gray/white
    },
    refill: {
      topBorder: "#8b5cf6", // Purple
      gradientFrom: "#f9fafb", // Very light gray
      gradientTo: "#f9fafb",
      iconBg: "transparent",
      iconColor: "#7c3aed", // Purple
      borderWidth: "2px",
      pattern: "package", // Package icon
      badgeText: "Refill",
      badgeColor: "#7c3aed", // Purple
      badgeBg: "#f8fafc", // Very light gray/white
    },
    lab: {
      topBorder: "#14b8a6", // Teal
      gradientFrom: "#f9fafb", // Very light gray
      gradientTo: "#f9fafb",
      iconBg: "transparent",
      iconColor: "#0d9488", // Teal
      borderWidth: "2px",
      pattern: "test-tube", // Test tube icon
      badgeText: "Lab Test",
      badgeColor: "#0d9488", // Teal
      badgeBg: "#f8fafc", // Very light gray/white
    },
    default: {
      topBorder: "#6b7280", // Gray
      gradientFrom: "#f9fafb", // Very light gray
      gradientTo: "#f9fafb",
      iconBg: "transparent",
      iconColor: "#4b5563", // Gray
      borderWidth: "2px",
      pattern: "alert-circle", // Alert circle icon
      badgeText: "Reminder",
      badgeColor: "#4b5563", // Gray
      badgeBg: "#f8fafc", // Very light gray/white
    },
  };

  // Get type style based on reminder type
  const getTypeStyle = (): ReminderTypeStyle => {
    const type = reminder.reminder_type?.toLowerCase();
    const phaseData = getPhaseTransitionMeta(reminder);

    // Simple styling for critical checkpoints
    if (phaseData.isCritical) {
      return {
        topBorder: "#f59e0b", // Amber/orange for critical
        gradientFrom: "#f9fafb", // Very light gray
        gradientTo: "#f9fafb",
        iconBg: "transparent",
        iconColor: "#b45309", // Amber
        borderWidth: "2px",
        pattern: "alert-circle",
        badgeText: "Critical",
        badgeColor: "#b45309", // Amber
        badgeBg: "#f8fafc", // Very light gray/white
      };
    }

    if (phaseData.isTransitionPoint) {
      return {
        topBorder: "#8b5cf6", // Purple for phase transitions
        gradientFrom: "#f9fafb", // Very light gray
        gradientTo: "#f9fafb",
        iconBg: "transparent",
        iconColor: "#7c3aed", // Purple
        borderWidth: "2px",
        pattern: "milestone", // Milestone icon
        badgeText: "Transition",
        badgeColor: "#7c3aed", // Purple
        badgeBg: "#f8fafc", // Very light gray/white
      };
    }

    // Default styling based on reminder type
    if (type?.includes("medication")) return typeStyles.medication;
    if (type?.includes("monthly") || type?.includes("checkup"))
      return typeStyles.monthlyCheckup;
    if (type?.includes("refill")) return typeStyles.refill;
    if (type?.includes("lab")) return typeStyles.lab;
    return typeStyles.default;
  };

  // Get the type style and create the icon
  const typeStyle = getTypeStyle();
  const typeIcon = getIconComponent(
    typeStyle.pattern,
    "h-3.5 w-3.5",
    typeStyle.iconBg,
    typeStyle.iconColor
  );

  // Define styles with proper contrast ratios for statuses
  const statusStyles = {
    completed: {
      border: "#16a34a",
      bg: "#f0fdf4",
      iconBg: "#dcfce7",
      text: "#166534",
      dotColor: "#16a34a",
      label: "Completed",
    },
    missed: {
      border: "#dc2626",
      bg: "#fef2f2",
      iconBg: "#fee2e2",
      text: "#991b1b",
      dotColor: "#dc2626",
      label: "Missed",
    },
    pending: {
      border: "#ca8a04",
      bg: "#fefce8",
      iconBg: "#fef9c3",
      text: "#854d0e",
      dotColor: "#ca8a04",
      label: "Pending",
    },
    overdue: {
      border: "#dc2626",
      bg: "#fef2f2",
      iconBg: "#fee2e2",
      text: "#991b1b",
      dotColor: "#dc2626",
      label: "Overdue",
    },
  };

  // Get status style based on status
  const getStatusStyle = () => {
    if (isPastDue) return statusStyles.overdue;
    const status = reminder.status?.toLowerCase();
    if (status === "completed") return statusStyles.completed;
    if (status === "missed") return statusStyles.missed;
    if (status === "pending") return statusStyles.pending;
    return statusStyles.pending;
  };
  // Get status style based on reminder status
  const statusStyle = getStatusStyle();

  // Check if this is a medication reminder for bulk selection
  const isMedicationReminder = reminder.reminder_type
    ?.toLowerCase()
    .includes("medication");
  const isSelected = selectedReminderIds.has(reminder.id?.toString() || "");

  // Generate detailed tooltip text for better accessibility
  const tooltipText = [
    `Type: ${formattedType}`,
    `Status: ${statusStyle.label}`,
    reminder.patient_name ? `Patient: ${reminder.patient_name}` : null,
    reminder.tb_code ? `TB Code: ${reminder.tb_code}` : null,
    timeDisplay ? `Time: ${timeDisplay}` : null,
    reminder.notes ? `Notes: ${reminder.notes}` : null,
  ]
    .filter(Boolean)
    .join("\n"); // For day/week view (more detailed)
  if (view.type === "timeGridDay" || view.type === "timeGridWeek") {
    return (
      <div
        className={`h-full flex flex-col overflow-hidden text-xs rounded-sm border-l-[3px] transition-all hover:shadow-sm relative ${
          bulkSelectionMode && isMedicationReminder && isSelected
            ? "ring-2 ring-blue-500 ring-offset-1"
            : ""
        }`}
        style={{
          borderLeftColor: statusStyle.border,
          borderTopWidth: "2px",
          borderTopStyle: "solid",
          borderTopColor: typeStyle.topBorder,
          backgroundColor: "#ffffff",
        }}
        title={tooltipText}
        aria-label={tooltipText.replace(/\n/g, ", ")}
        role="button"
        onClick={(e) => {
          if (bulkSelectionMode && isMedicationReminder && onReminderSelect) {
            e.stopPropagation();
            onReminderSelect(reminder.id?.toString() || "", !isSelected);
          }
        }}
      >
        {/* Bulk selection checkbox */}
        {bulkSelectionMode && isMedicationReminder && (
          <div className="absolute top-1 right-1 z-10">
            <Checkbox
              checked={isSelected}
              onCheckedChange={(checked) => {
                if (onReminderSelect) {
                  onReminderSelect(reminder.id?.toString() || "", !!checked);
                }
              }}
              className="bg-white/90 border-2 border-blue-500 data-[state=checked]:bg-blue-500 data-[state=checked]:border-blue-500"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}

        <div
          className="py-1 px-1.5 border-b border-b-opacity-10"
          style={{ borderBottomColor: statusStyle.border }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-medium">
              <span
                className="flex items-center justify-center"
                style={{ color: typeStyle.iconColor }}
              >
                {typeIcon &&
                  React.cloneElement(typeIcon, { className: "h-3.5 w-3.5" })}
              </span>
              {/* Simple type badge */}
              <span
                className="text-xs font-medium rounded-sm px-1 inline-flex items-center gap-1"
                style={{
                  color: typeStyle.badgeColor,
                }}
              >
                {typeStyle.badgeText || shortType}
              </span>
              {isCriticalCheckpoint && (
                <span className="inline-flex items-center ml-1 text-amber-600">
                  <AlertCircle className="h-3 w-3 mr-0.5" />
                  <span className="text-[9px] font-bold">CRITICAL</span>
                </span>
              )}
            </div>

            <span
              className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: statusStyle.iconBg,
                color: statusStyle.text,
              }}
            >
              {statusStyle.label}
            </span>
          </div>
        </div>

        <div className="p-1.5 flex-1 overflow-hidden">
          <div className="font-medium text-slate-700 truncate">
            {reminder.patient_name || reminder.tb_code || "N/A"}
          </div>

          {reminder.notes && (
            <div className="text-[10px] text-slate-500 line-clamp-2 mt-0.5 leading-tight overflow-hidden">
              {reminder.notes}
            </div>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between">
          <div className="flex flex-wrap gap-1">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-medium ${statusStyle.bg} ${statusStyle.text} border ${statusStyle.border}`}
            >
              <span
                className={`mr-1 h-1.5 w-1.5 rounded-full ${statusStyle.dotColor}`}
              />
              {statusStyle.label}
            </span>

            {/* Phase transition indicators */}
            {isPhaseTransition && (
              <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-medium bg-purple-100 text-purple-800 border border-purple-200">
                <Milestone className="h-2.5 w-2.5 mr-0.5" />
                Phase Change
              </span>
            )}

            {/* Sputum test indicator */}
            {phaseTransitionData.requiresSputum && (
              <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-medium bg-cyan-100 text-cyan-800 border border-cyan-200">
                <FlaskConical className="h-2.5 w-2.5 mr-0.5" />
                Sputum Test
              </span>
            )}
          </div>
        </div>
      </div>
    );
  } // Optimized Month view (default and main view) with consistent height
  return (
    <div
      className={`relative w-full h-[72px] text-xs rounded-md border transition-all duration-200 hover:scale-[1.02] hover:shadow-md cursor-pointer overflow-hidden ${
        bulkSelectionMode && isMedicationReminder && isSelected
          ? "ring-2 ring-blue-500 ring-offset-1"
          : ""
      }`}
      style={{
        background: `linear-gradient(135deg, ${statusStyle.bg}, ${typeStyle.gradientFrom})`,
        borderColor: statusStyle.border,
        borderLeft: `4px solid ${typeStyle.topBorder}`,
      }}
      title={tooltipText}
      aria-label={tooltipText.replace(/\n/g, ", ")}
      role="button"
      onClick={(e) => {
        if (bulkSelectionMode && isMedicationReminder && onReminderSelect) {
          e.stopPropagation();
          onReminderSelect(reminder.id?.toString() || "", !isSelected);
        }
      }}
    >
      {/* Bulk selection checkbox */}
      {bulkSelectionMode && isMedicationReminder && (
        <div className="absolute top-1 left-1 z-10">
          <Checkbox
            checked={isSelected}
            onCheckedChange={(checked) => {
              if (onReminderSelect) {
                onReminderSelect(reminder.id?.toString() || "", !!checked);
              }
            }}
            className="bg-white/90 border-2 border-blue-500 data-[state=checked]:bg-blue-500 data-[state=checked]:border-blue-500"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      <div className="p-2 h-full flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center justify-center rounded-md p-1 ${typeStyle.iconBg} shrink-0`}
            >
              {typeIcon &&
                React.cloneElement(typeIcon, { className: "h-3.5 w-3.5" })}
            </span>

            <span
              className="text-xs font-semibold truncate"
              style={{
                color: isPastDue ? statusStyle.text : typeStyle.iconColor,
                maxWidth: "80px",
              }}
            >
              {shortType}
              {isCriticalCheckpoint && (
                <span className="inline-flex items-center ml-1 text-amber-600">
                  <AlertCircle className="h-3 w-3 mr-0.5" />
                  <span className="text-[9px] font-bold">CRITICAL</span>
                </span>
              )}
            </span>
          </div>

          {/* Status indicator with improved visibility */}
          <div className="flex items-center gap-1.5">
            {timeDisplay && (
              <span className="text-[10px] text-slate-500 bg-white/70 px-1 py-0.5 rounded hidden sm:inline-block">
                {timeDisplay}
              </span>
            )}
            <div
              className="h-2.5 w-2.5 rounded-full shrink-0 border border-white/50"
              style={{ backgroundColor: statusStyle.dotColor }}
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="text-[11px] leading-tight text-slate-700 font-medium truncate">
          {reminder.patient_name || reminder.tb_code || "N/A"}
        </div>

        {/* Enhanced status badge */}
        <div className="flex justify-between items-center mt-auto">
          <span
            className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-medium"
            style={{
              backgroundColor: statusStyle.iconBg,
              color: statusStyle.text,
            }}
          >
            {statusStyle.label}
          </span>

          {/* Reminder notes indicator */}
          {reminder.notes && (
            <div className="text-[8px] text-slate-500 opacity-70">📝</div>
          )}
        </div>
      </div>

      {/* Subtle gradient overlay for depth */}
      <div
        className="absolute inset-0 rounded-md opacity-5 pointer-events-none"
        style={{
          background: `linear-gradient(135deg, transparent 30%, ${typeStyle.topBorder})`,
        }}
      />

      {/* Highlight effect for overdue items */}
      {isPastDue && (
        <div className="absolute top-0 right-0 w-0 h-0 border-l-[8px] border-l-transparent border-t-[8px] border-t-red-500 opacity-80" />
      )}
    </div>
  );
}
