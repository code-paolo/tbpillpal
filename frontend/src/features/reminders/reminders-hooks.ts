import { format } from "date-fns";
import { REMINDER_TYPES, prettifyTypeName } from "./reminders-types";

/**
 * Format a date for display
 * @param date Date to format
 * @param includeTime Whether to include time in the formatted output
 * @returns Formatted date string
 */
export function formatReminderDate(
  date: Date | null,
  includeTime = true
): string {
  if (!date) return "N/A";
  return includeTime ? format(date, "PPP p") : format(date, "PPP");
}

/**
 * Get a formatted reminder type label
 * @param type Reminder type string
 * @returns Formatted type label
 */
export function getFormattedReminderType(type: string): string {
  if (!type) return "Unknown";

  return (
    REMINDER_TYPES[type as keyof typeof REMINDER_TYPES]?.label ||
    prettifyTypeName(type)
  );
}

/**
 * Check if a reminder is overdue
 * @param dueDate Due date of the reminder
 * @param status Current status of the reminder
 * @returns Boolean indicating if the reminder is overdue
 */
export function isReminderOverdue(dueDate: Date, status: string): boolean {
  if (status === "Completed" || status === "Cancelled") return false;

  const now = new Date();
  return dueDate < now;
}

/**
 * Get due status text based on when the reminder is due
 * @param dueDate Due date of the reminder
 * @returns String indicating when the reminder is due
 */
export function getReminderDueStatus(dueDate: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const reminderDate = new Date(
    dueDate.getFullYear(),
    dueDate.getMonth(),
    dueDate.getDate()
  );

  if (reminderDate.getTime() === today.getTime()) return "Today";
  if (reminderDate.getTime() === tomorrow.getTime()) return "Tomorrow";
  if (reminderDate < today) return "Overdue";

  const diffTime = Math.abs(reminderDate.getTime() - today.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays <= 7) return `In ${diffDays} day${diffDays > 1 ? "s" : ""}`;

  return format(dueDate, "MMM d, yyyy");
}
