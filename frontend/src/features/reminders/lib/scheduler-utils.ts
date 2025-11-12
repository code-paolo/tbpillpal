import { format, isPast, toDate as dateFnsToDate } from "date-fns";
import { Timestamp } from "firebase/firestore";
import { ExtendedReminder } from "../types/reminder-types";
import {
  StatusMetadata,
  WeightValidationResult,
  HolidayInfo,
} from "../types/scheduler";
import {
  STATUS_META_MAP,
  DEFAULT_STATUS_META,
  CACHE_CONFIG,
  WEIGHT_VALIDATION,
  HOLIDAY_COLORS,
} from "../constants/scheduler";

// Ultra-fast caching with Map for O(1) lookups
const dateCache = new Map<string, Date>();
const iconCache = new Map<string, string>();
const typeFormatCache = new Map<string, string>();
const searchableTextCache = new Map<string, string>();

// Cache management with LRU-style cleanup
function manageCacheSize<K, V>(cache: Map<K, V>, limit: number): void {
  if (cache.size >= limit) {
    const firstKey = cache.keys().next().value;
    if (firstKey !== undefined) {
      cache.delete(firstKey);
    }
  }
}

/**
 * Optimized date conversion with aggressive caching
 */
export function toDate(date: unknown): Date {
  if (!date) return new Date();

  // Fast path for Date objects
  if (date instanceof Date) return date;

  // Create cache key for non-Date objects
  const cacheKey =
    typeof date === "object" && date !== null && "seconds" in date
      ? `timestamp:${(date as any).seconds}:${(date as any).nanoseconds || 0}`
      : `other:${String(date)}`;

  // Check cache first
  if (dateCache.has(cacheKey)) {
    return dateCache.get(cacheKey)!;
  }

  let result: Date;

  // Firebase Timestamp with toDate method
  if (
    date &&
    typeof date === "object" &&
    "toDate" in date &&
    typeof (date as any).toDate === "function"
  ) {
    result = (date as Timestamp).toDate();
  }
  // Numeric timestamp
  else if (typeof date === "number") {
    result = new Date(date);
  }
  // String or other parseable format
  else {
    try {
      result = dateFnsToDate(date as any);
    } catch {
      result = new Date(); // Fallback to current date
    }
  }

  // Cache with size management
  manageCacheSize(dateCache, CACHE_CONFIG.DATE_CONVERSION.maxSize);
  dateCache.set(cacheKey, result);

  return result;
}

/**
 * Get status metadata with caching
 */
export function getStatusMeta(status: string): StatusMetadata {
  return STATUS_META_MAP.get(status?.toLowerCase()) || DEFAULT_STATUS_META;
}

/**
 * Optimized reminder type icon mapping with caching
 */
export function getReminderTypeIconName(type: string | undefined): string {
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
    case "medicationrefill":
      iconName = "package";
      break;
    case "lab":
    case "labtest":
      iconName = "test-tube";
      break;
    default:
      iconName = "alert-circle";
  }

  manageCacheSize(iconCache, CACHE_CONFIG.REMINDER_TYPE_ICONS.maxSize);
  iconCache.set(lowerType, iconName);
  return iconName;
}

/**
 * Optimized reminder type formatting with caching
 */
export function formatReminderType(type: string | undefined): string {
  if (!type) return "Unknown";

  if (typeFormatCache.has(type)) {
    return typeFormatCache.get(type)!;
  }

  // Convert camelCase to readable format
  const formatted = type
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (str) => str.toUpperCase())
    .trim();

  manageCacheSize(typeFormatCache, CACHE_CONFIG.TYPE_FORMATTING.maxSize);
  typeFormatCache.set(type, formatted);
  return formatted;
}

/**
 * Firebase Timestamp type guard
 */
export function isFirebaseTimestamp(
  value: unknown
): value is { toDate: () => Date } {
  return (
    value !== null &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof (value as any).toDate === "function"
  );
}

/**
 * Generate searchable text for reminders with caching
 */
export function getSearchableText(reminder: ExtendedReminder): string {
  if (searchableTextCache.has(reminder.id)) {
    return searchableTextCache.get(reminder.id)!;
  }

  const searchableText = `${reminder.patient_name || ""} ${
    reminder.tb_code || ""
  } ${reminder.reminder_type || ""} ${reminder.notes || ""} ${
    reminder.status || ""
  }`.toLowerCase();

  manageCacheSize(searchableTextCache, CACHE_CONFIG.SEARCHABLE_TEXT.maxSize);
  searchableTextCache.set(reminder.id, searchableText);
  return searchableText;
}

/**
 * Alias for getSearchableText for consistency
 */
export const generateSearchableText = getSearchableText;

/**
 * Debounce function for performance optimization
 */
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

/**
 * Validate weight changes for TB patients
 */
export function validateWeightChange(
  currentWeight: number,
  previousWeight: number,
  checkupDate: Date,
  patientId: string
): WeightValidationResult {
  // Basic range validation
  if (
    currentWeight < WEIGHT_VALIDATION.MIN_CHILD_WEIGHT ||
    currentWeight > WEIGHT_VALIDATION.MAX_REASONABLE_WEIGHT
  ) {
    return {
      isValid: false,
      message: `Weight must be between ${WEIGHT_VALIDATION.MIN_CHILD_WEIGHT}kg and ${WEIGHT_VALIDATION.MAX_REASONABLE_WEIGHT}kg. Please verify the entered weight.`,
      severity: "error",
    };
  }

  // No previous weight to compare
  if (!previousWeight || previousWeight <= 0) {
    return { isValid: true };
  }

  const weightDiff = currentWeight - previousWeight;
  const weightDiffAbs = Math.abs(weightDiff);
  const percentChange = (weightDiffAbs / previousWeight) * 100;

  // Check for extreme weight loss
  if (
    weightDiff < 0 &&
    weightDiffAbs > WEIGHT_VALIDATION.MAX_WEIGHT_LOSS_PER_MONTH_KG
  ) {
    return {
      isValid: false,
      message: `Significant weight loss detected: ${weightDiffAbs.toFixed(
        1
      )}kg loss from ${previousWeight}kg to ${currentWeight}kg. This may indicate worsening TB symptoms or medication side effects.`,
      severity: "error",
    };
  }

  // Check for extreme weight gain
  if (
    weightDiff > 0 &&
    weightDiffAbs > WEIGHT_VALIDATION.MAX_WEIGHT_GAIN_PER_MONTH_KG
  ) {
    return {
      isValid: false,
      message: `Unusual weight gain detected: ${weightDiffAbs.toFixed(
        1
      )}kg gain from ${previousWeight}kg to ${currentWeight}kg. Please verify the measurement.`,
      severity: "error",
    };
  }

  // Check percentage-based changes
  if (percentChange > WEIGHT_VALIDATION.MAX_PERCENT_CHANGE_PER_MONTH) {
    return {
      isValid: false,
      message: `Extreme weight change detected: ${percentChange.toFixed(
        1
      )}% change. Changes >10% of body weight in one month are unusual.`,
      severity: "error",
    };
  }

  // Warning for moderate changes
  if (
    weightDiff < 0 &&
    weightDiffAbs > WEIGHT_VALIDATION.MODERATE_WEIGHT_CHANGE_THRESHOLD_KG &&
    weightDiffAbs <= WEIGHT_VALIDATION.MAX_WEIGHT_LOSS_PER_MONTH_KG
  ) {
    return {
      isValid: true,
      message: `Moderate weight loss noted: ${weightDiffAbs.toFixed(
        1
      )}kg loss. Monitor closely for TB symptoms.`,
      severity: "warning",
    };
  }

  if (
    weightDiff > 0 &&
    weightDiffAbs > WEIGHT_VALIDATION.MODERATE_WEIGHT_CHANGE_THRESHOLD_KG &&
    weightDiffAbs <= WEIGHT_VALIDATION.MAX_WEIGHT_GAIN_PER_MONTH_KG
  ) {
    return {
      isValid: true,
      message: `Good weight gain noted: ${weightDiffAbs.toFixed(
        1
      )}kg gain. This is positive progress for TB treatment.`,
      severity: "warning",
    };
  }

  return { isValid: true };
}

/**
 * Get holiday type color
 */
export function getHolidayTypeColor(type?: string): string {
  if (!type) return HOLIDAY_TYPE_COLORS.custom;
  return (
    HOLIDAY_TYPE_COLORS[type as keyof typeof HOLIDAY_TYPE_COLORS] ||
    HOLIDAY_TYPE_COLORS.custom
  );
}

/**
 * Get holiday scope color
 */
export function getHolidayScopeColor(scope?: string): string {
  if (!scope) return HOLIDAY_SCOPE_COLORS.custom;
  return (
    HOLIDAY_SCOPE_COLORS[scope as keyof typeof HOLIDAY_SCOPE_COLORS] ||
    HOLIDAY_SCOPE_COLORS.custom
  );
}

/**
 * Format holiday type for display
 */
export function formatHolidayType(type?: string): string {
  switch (type) {
    case "regular":
      return "Regular Holiday";
    case "special_non_working":
      return "Special Non-Working";
    case "special_working":
      return "Special Working Day";
    case "custom":
      return "Custom Holiday";
    default:
      return "Holiday";
  }
}

/**
 * Get holiday impact message
 */
export function getHolidayImpactMessage(holiday?: Holiday): string {
  if (!holiday) return "Holiday information not available.";

  const { type, scope } = holiday;
  let message = "";

  if (type === "regular") {
    message =
      "This is a regular holiday where most businesses, government offices, and schools are closed. Medical facilities may have limited services.";
  } else if (type === "special_non_working") {
    message =
      "This is a special non-working day. Government offices and many businesses are closed, but private establishments may remain open. Monthly checkup schedules may be affected.";
  } else if (type === "special_working") {
    message =
      "This is a special working day. Most businesses and offices remain open, but it's still a commemorative day. Medical services should operate normally.";
  } else if (type === "custom") {
    message =
      "This is a custom holiday specific to your facility or region. Check with your local administration for specific impacts on services.";
  } else {
    message =
      "Please verify with local authorities for specific service impacts on this holiday.";
  }

  if (scope === "national") {
    message += " This holiday affects the entire country.";
  } else if (scope === "regional") {
    message += " This holiday is specific to certain regions.";
  } else if (scope === "local") {
    message += " This holiday is specific to the local area.";
  }

  return message;
}

/**
 * Check if reminder date matches linked checkup date
 */
export function checkReminderDateSync(reminder: ExtendedReminder): {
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
 * Clear all caches (useful for testing or memory management)
 */
export function clearAllCaches(): void {
  dateCache.clear();
  iconCache.clear();
  typeFormatCache.clear();
  searchableTextCache.clear();
}

/**
 * Get cache statistics for debugging
 */
export function getCacheStats(): Record<string, number> {
  return {
    dateCache: dateCache.size,
    iconCache: iconCache.size,
    typeFormatCache: typeFormatCache.size,
    searchableTextCache: searchableTextCache.size,
  };
}
