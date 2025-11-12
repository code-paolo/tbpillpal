import { format } from "date-fns";
import { toDate } from "./reminder-utils";

// Simple debounce function
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: NodeJS.Timeout;

  return (...args: Parameters<T>) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func(...args), delay);
  };
}

// Format date for display
export function formatDisplayDate(date: any): string {
  return format(toDate(date), "MMM dd, yyyy");
}

// Format time for display
export function formatDisplayTime(date: any): string {
  return format(toDate(date), "hh:mm a");
}

// Get status color
export function getStatusColor(status: string): string {
  switch (status?.toLowerCase()) {
    case "completed":
      return "#10b981";
    case "missed":
      return "#ef4444";
    case "pending":
      return "#f59e0b";
    case "for review":
      return "#3b82f6";
    default:
      return "#6b7280";
  }
}

// Get reminder type icon
export function getReminderIcon(type: string): string {
  switch (type?.toLowerCase()) {
    case "medication":
    case "medicationintake":
      return "pill";
    case "monthlycheckup":
      return "calendar";
    case "refill":
      return "package";
    case "lab":
      return "test-tube";
    default:
      return "alert-circle";
  }
}

// Check if reminder is overdue
export function isOverdue(dueDate: any): boolean {
  const due = toDate(dueDate);
  const now = new Date();
  return due < now;
}

// Generate search text for reminder
export function createSearchText(reminder: any): string {
  return [
    reminder.patient_name,
    reminder.tb_code,
    reminder.reminder_type,
    reminder.status,
    reminder.notes,
    reminder.medication_name,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}
