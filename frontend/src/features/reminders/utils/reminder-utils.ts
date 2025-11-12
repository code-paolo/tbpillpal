import { format, isPast, toDate as dateFnsToDate } from "date-fns";
import { BadgeVariant, ExtendedReminder } from "../types/reminder-types";
import { Timestamp } from "firebase/firestore";

// Cache for date conversions to avoid repeated processing
const dateCache = new Map<string, Date>();
const DATE_CACHE_SIZE_LIMIT = 1000;

// Our optimized toDate function with caching
export function toDate(date: any): Date {
  if (!date) return new Date();

  // If it's already a Date object, return it
  if (date instanceof Date) return date;

  // Create cache key for non-Date objects
  const cacheKey =
    typeof date === "object" && date.seconds
      ? `timestamp:${date.seconds}:${date.nanoseconds || 0}`
      : `other:${String(date)}`;

  // Check cache first
  if (dateCache.has(cacheKey)) {
    return dateCache.get(cacheKey)!;
  }

  let result: Date;

  // If it's a Firebase Timestamp with toDate method
  if (date && typeof date.toDate === "function") {
    result = date.toDate();
  }
  // If it's a number (timestamp), convert to Date
  else if (typeof date === "number") {
    result = new Date(date);
  }
  // Otherwise try to parse it
  else {
    result = dateFnsToDate(date);
  }

  // Cache the result (with size limit to prevent memory leaks)
  if (dateCache.size >= DATE_CACHE_SIZE_LIMIT) {
    // Remove oldest entries (simple FIFO)
    const firstKey = dateCache.keys().next().value;
    dateCache.delete(firstKey);
  }
  dateCache.set(cacheKey, result);

  return result;
}

// Cache for icon names and formatted types
const iconCache = new Map<string, string>();
const typeFormatCache = new Map<string, string>();

// Optimized helper function to get the appropriate icon name for a reminder type
export const getReminderTypeIconName = (type: string | undefined): string => {
  if (!type) return "alert-circle";

  const lowerType = type.toLowerCase();
  if (iconCache.has(lowerType)) {
    return iconCache.get(lowerType)!;
  }

  let iconName: string;
  switch (lowerType) {
    case "medication":
    case "medicationintake":
      iconName = "pill";
      break;
    case "monthlycheckup":
      iconName = "calendar";
      break;
    case "refill":
      iconName = "package";
      break;
    case "lab":
      iconName = "test-tube";
      break;
    default:
      iconName = "alert-circle";
  }

  iconCache.set(lowerType, iconName);
  return iconName;
};

// Optimized function to format reminder type with proper spacing
export function formatReminderType(type: string | undefined): string {
  if (!type) return "Unknown";

  if (typeFormatCache.has(type)) {
    return typeFormatCache.get(type)!;
  }

  // Replace camelCase with spaces (e.g., MedicationIntake → Medication Intake)
  const formatted = type
    .replace(/([A-Z])/g, " $1") // Add space before capitals
    .replace(/^./, (str) => str.toUpperCase()) // Capitalize first letter
    .trim(); // Remove any extra spaces

  typeFormatCache.set(type, formatted);
  return formatted;
}

// Function to get status color for calendar events
export const getStatusColorVar = (status: string): string => {
  switch (status?.toLowerCase()) {
    case "completed":
      return "var(--green-500, #10b981)";
    case "missed":
      return "var(--red-500, #ef4444)";
    case "pending":
      return "var(--yellow-500, #f59e0b)";
    default:
      return "var(--blue-500, #3b82f6)";
  }
};

// Function to get status meta information
export function getStatusMeta(status: string): {
  color: string;
  iconName: string;
  label: string;
  badge: BadgeVariant;
} {
  switch (status?.toLowerCase()) {
    case "completed":
      return {
        color: "var(--green-500)",
        iconName: "check-circle",
        label: "Completed",
        badge: "success",
      };
    case "missed":
      return {
        color: "var(--red-500)",
        iconName: "x",
        label: "Missed",
        badge: "destructive",
      };
    case "pending":
      return {
        color: "var(--yellow-500)",
        iconName: "clock",
        label: "Pending",
        badge: "warning",
      };
    case "for review":
      return {
        color: "var(--blue-500)",
        iconName: "alert-octagon",
        label: "For Review",
        badge: "secondary",
      };
    case "invalid":
      return {
        color: "var(--gray-500)",
        iconName: "x-circle",
        label: "Invalid",
        badge: "outline",
      };
    default:
      return {
        color: "var(--gray-400)",
        iconName: "alert-circle",
        label: status || "Unknown",
        badge: "default",
      };
  }
}

// Firebase Timestamp type guard
export const isFirebaseTimestamp = (
  value: any
): value is { toDate: () => Date } => {
  return (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  );
};

// Helper function to get video URL from reminder
export const getVideoUrl = (reminder: ExtendedReminder): string | undefined => {
  return reminder.video_url || (reminder as any).video_proof_url;
};

/**
 * Sync reminder due_date with linked monthly checkup date
 * This fixes mismatches where reminder due_date doesn't match the actual checkup_date
 */
export async function syncReminderWithCheckupDate(
  reminderId: string,
  monthlyCheckupRef: any
): Promise<boolean> {
  try {
    const { getFirestore, doc, getDoc, updateDoc, serverTimestamp } =
      await import("firebase/firestore");

    const db = getFirestore();

    // Get the monthly checkup document
    const checkupDoc = await getDoc(monthlyCheckupRef);
    if (!checkupDoc.exists()) {
      console.warn(
        `Monthly checkup document not found for reminder ${reminderId}`
      );
      return false;
    }

    const checkupData = checkupDoc.data();
    const checkupDate = (checkupData as any)?.checkup_date;

    if (!checkupDate) {
      console.warn(
        `No checkup_date found in monthly checkup for reminder ${reminderId}`
      );
      return false;
    }

    // Update the reminder's due_date to match the checkup_date
    const reminderRef = doc(db, "reminders", reminderId);
    await updateDoc(reminderRef, {
      due_date: checkupDate,
      updated_at: serverTimestamp(),
      sync_note: "Synced due_date with linked monthly checkup date",
    });

    console.log(
      `✅ Synced reminder ${reminderId} due_date with checkup date:`,
      checkupDate.toDate ? checkupDate.toDate() : checkupDate
    );

    return true;
  } catch (error) {
    console.error(
      `❌ Error syncing reminder ${reminderId} with checkup date:`,
      error
    );
    return false;
  }
}

/**
 * Check if a reminder's due_date matches its linked monthly checkup date
 */
export function checkReminderDateSync(reminder: any): {
  isSynced: boolean;
  reminderDate: Date;
  checkupDate?: Date;
  daysDifference?: number;
} {
  const reminderDate = toDate(reminder.due_date);

  // Check if this is a monthly checkup reminder with linked data
  if (
    (reminder.reminder_type === "MonthlyCheckup" ||
      reminder.reminder_type?.toLowerCase().includes("monthly")) &&
    reminder.linkedObject?.checkup_date
  ) {
    const checkupDate = reminder.linkedObject.checkup_date.toDate
      ? reminder.linkedObject.checkup_date.toDate()
      : new Date(reminder.linkedObject.checkup_date);

    const timeDiff = Math.abs(reminderDate.getTime() - checkupDate.getTime());
    const daysDifference = Math.round(timeDiff / (1000 * 60 * 60 * 24));

    return {
      isSynced: daysDifference === 0,
      reminderDate,
      checkupDate,
      daysDifference,
    };
  }

  return {
    isSynced: true, // Non-monthly checkup reminders are considered synced
    reminderDate,
  };
}

/**
 * Batch sync all monthly checkup reminders with their linked checkup dates
 * Use this to fix existing data mismatches in the database
 */
export async function batchSyncMonthlyCheckupReminders(): Promise<{
  total: number;
  synced: number;
  errors: number;
  results: Array<{
    id: string;
    status: "synced" | "error" | "skipped";
    message?: string;
  }>;
}> {
  try {
    const { getFirestore, collection, query, where, getDocs } = await import(
      "firebase/firestore"
    );
    const db = getFirestore();

    // Query all monthly checkup reminders
    const remindersQuery = query(
      collection(db, "reminders"),
      where("reminder_type", "==", "MonthlyCheckup")
    );

    const snapshot = await getDocs(remindersQuery);
    const results: Array<{
      id: string;
      status: "synced" | "error" | "skipped";
      message?: string;
    }> = [];
    let synced = 0;
    let errors = 0;

    console.log(
      `🔄 Found ${snapshot.docs.length} monthly checkup reminders to check`
    );

    for (const doc of snapshot.docs) {
      const reminder = { id: doc.id, ...doc.data() } as any;

      try {
        // Check if reminder has a monthly_checkup_ref
        if (reminder.monthly_checkup_ref) {
          const syncResult = await syncReminderWithCheckupDate(
            reminder.id,
            reminder.monthly_checkup_ref
          );

          if (syncResult) {
            results.push({ id: reminder.id, status: "synced" });
            synced++;
          } else {
            results.push({
              id: reminder.id,
              status: "error",
              message: "Sync function returned false",
            });
            errors++;
          }
        } else {
          results.push({
            id: reminder.id,
            status: "skipped",
            message: "No monthly_checkup_ref found",
          });
        }
      } catch (error) {
        console.error(`Error syncing reminder ${reminder.id}:`, error);
        results.push({
          id: reminder.id,
          status: "error",
          message: error instanceof Error ? error.message : "Unknown error",
        });
        errors++;
      }
    }

    const summary = {
      total: snapshot.docs.length,
      synced,
      errors,
      results,
    };

    console.log(`✅ Batch sync completed:`, summary);
    return summary;
  } catch (error) {
    console.error("❌ Error in batch sync:", error);
    throw error;
  }
}
