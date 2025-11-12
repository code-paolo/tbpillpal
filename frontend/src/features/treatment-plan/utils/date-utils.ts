import { format, parseISO, isValid } from "date-fns";
import { Timestamp } from "firebase/firestore";

type DateType = Date | string | Timestamp | any;

/**
 * Type guard for Firestore Timestamp
 */
export function isTimestamp(value: any): value is Timestamp {
  return (
    value !== null &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function" &&
    "seconds" in value &&
    "nanoseconds" in value &&
    typeof value.seconds === "number" &&
    typeof value.nanoseconds === "number"
  );
}

/**
 * Type guard for JavaScript Date object
 */
export function isJsDate(value: any): value is Date {
  return value instanceof Date && !isNaN(value.getTime());
}

/**
 * Type guard for objects that look like Timestamps
 * (e.g., deserialized Timestamps that lost their prototype chain)
 */
export function isTimestampLike(value: any): boolean {
  return (
    value !== null &&
    typeof value === "object" &&
    "seconds" in value &&
    "nanoseconds" in value &&
    typeof value.seconds === "number" &&
    typeof value.nanoseconds === "number" &&
    !("toDate" in value && typeof value.toDate === "function")
  );
}

/**
 * Safely creates a Firestore Timestamp from a date-like value
 * Returns undefined if conversion fails
 */
export function toFirestoreTimestamp(value: DateType): Timestamp | undefined {
  const jsDate = toJsDate(value);
  if (!jsDate) return undefined;

  try {
    return Timestamp.fromDate(jsDate);
  } catch (e) {
    console.error("Error converting to Firestore Timestamp:", value, e);
    return undefined;
  }
}

/**
 * Strictly validates a date value to ensure it's usable in Firestore
 * Returns the validation result and appropriate error message
 */
export function validateDateForFirestore(value: DateType): {
  isValid: boolean;
  timestamp?: Timestamp;
  jsDate?: Date;
  errorMessage?: string;
} {
  if (!value) {
    return {
      isValid: false,
      errorMessage: "Date value is empty or undefined",
    };
  }

  // Try to convert to JS Date first
  const jsDate = toJsDate(value);
  if (!jsDate) {
    return {
      isValid: false,
      errorMessage: `Could not convert ${JSON.stringify(
        value
      )} to a valid JavaScript Date`,
    };
  }

  // Try to convert to Timestamp
  try {
    const timestamp = Timestamp.fromDate(jsDate);
    return {
      isValid: true,
      timestamp,
      jsDate,
    };
  } catch (e) {
    return {
      isValid: false,
      jsDate,
      errorMessage: `Valid JavaScript Date could not be converted to a Firestore Timestamp: ${
        e instanceof Error ? e.message : String(e)
      }`,
    };
  }
}

/**
 * Convert any date-like value to a JavaScript Date object
 * Returns undefined if conversion fails
 */
export function toJsDate(value: DateType): Date | undefined {
  if (!value) return undefined;

  if (isJsDate(value)) return value;

  if (isTimestamp(value)) return value.toDate();

  if (typeof value === "string") {
    try {
      // Try parseISO first for ISO format strings (YYYY-MM-DD)
      const parsedISO = parseISO(value);
      if (isValid(parsedISO)) return parsedISO;

      // Fallback to regular Date constructor
      const parsedDate = new Date(value);
      return isValid(parsedDate) ? parsedDate : undefined;
    } catch (e) {
      console.error("Error parsing date string:", value, e);
      return undefined;
    }
  }

  if (isTimestampLike(value)) {
    try {
      return new Date(value.seconds * 1000);
    } catch (e) {
      console.error("Error converting timestamp-like object:", value, e);
      return undefined;
    }
  }

  // Last attempt - try direct Date constructor
  try {
    const date = new Date(value);
    return isValid(date) ? date : undefined;
  } catch (e) {
    console.error("Error converting to Date:", value, e);
    return undefined;
  }
}

export const formatDate = (date: DateType): string => {
  if (!date) return "N/A";
  try {
    if (typeof date === "string") {
      // Attempt to parse ISO string first, common from date pickers or API string dates
      const parsedISO = parseISO(date);
      if (isValid(parsedISO)) {
        return format(parsedISO, "MMM d, yyyy");
      }
      // If not a valid ISO, try new Date() as a fallback for other string formats
      // though this can be less reliable.
      const parsedGeneric = new Date(date);
      if (isValid(parsedGeneric)) {
        return format(parsedGeneric, "MMM d, yyyy");
      }
      return "Invalid date string";
    }
    if (isTimestamp(date)) {
      // Firestore Timestamp
      return format(date.toDate(), "MMM d, yyyy");
    }
    if (isJsDate(date)) {
      // JavaScript Date object
      return format(date, "MMM d, yyyy");
    }
    // Handle cases where date might be an object with seconds/nanoseconds but not a Timestamp instance
    if (isTimestampLike(date)) {
      return format(new Date(date.seconds * 1000), "MMM d, yyyy");
    }
    return "Invalid date object";
  } catch (error) {
    console.error("Error formatting date:", date, error);
    return "Error";
  }
};
