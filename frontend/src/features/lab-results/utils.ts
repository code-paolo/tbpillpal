import { Timestamp } from "firebase/firestore";

/**
 * Formats a date for display
 * @param date Date to format - can be Date, Timestamp, string or undefined
 * @returns Formatted date string
 */
export const formatDate = (
  date: Date | Timestamp | string | undefined
): string => {
  if (!date) return "Unknown date";

  if (date instanceof Timestamp) {
    return new Date(date.seconds * 1000).toLocaleDateString();
  }

  if (typeof date === "object" && "seconds" in date) {
    return new Date((date as any).seconds * 1000).toLocaleDateString();
  }

  return new Date(date).toLocaleDateString();
};

/**
 * Converts a Firebase Timestamp to a JavaScript Date
 * @param timestamp Timestamp to convert
 * @returns JavaScript Date object
 */
export const convertTimestampToDate = (
  timestamp: Timestamp | Date | any
): Date => {
  if (timestamp instanceof Timestamp) {
    return new Date(timestamp.seconds * 1000);
  }

  if (timestamp && typeof timestamp === "object" && "seconds" in timestamp) {
    return new Date(timestamp.seconds * 1000);
  }

  if (timestamp instanceof Date) {
    return timestamp;
  }

  return new Date(timestamp);
};
