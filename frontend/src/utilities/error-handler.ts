import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/constants/collections";

/**
 * Error severity levels for the application
 */
export type ErrorSeverity = "critical" | "high" | "medium" | "low";

/**
 * Error categories in the TB Treatment Companion system
 */
export type ErrorCategory =
  | "database"
  | "authentication"
  | "notification"
  | "medication"
  | "treatment"
  | "lab_results"
  | "patient_data"
  | "ui"
  | "network"
  | "permission"
  | "validation"
  | "external_api";

/**
 * Structure for standardized error tracking
 */
export interface ErrorDetails {
  message: string;
  category: ErrorCategory;
  severity: ErrorSeverity;
  source?: string;
  stackTrace?: string;
  metadata?: Record<string, any>;
  timestamp?: Date;
  userId?: string;
  patientId?: string;
  tbCode?: string;
}

/**
 * Centralized error handling utility
 */
export class ErrorHandler {
  /**
   * Log an error to the console with standardized format
   */
  static logError(
    error: Error | unknown,
    details: Partial<ErrorDetails> = {}
  ): void {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : undefined;

    const errorDetails: ErrorDetails = {
      message: details.message || errorMessage,
      category: details.category || "database",
      severity: details.severity || "medium",
      source: details.source || "unknown",
      stackTrace: errorStack || details.stackTrace,
      metadata: details.metadata || {},
      timestamp: new Date(),
      userId: details.userId,
      patientId: details.patientId,
      tbCode: details.tbCode,
    };

    // Log to console
    console.error(
      `[${errorDetails.severity.toUpperCase()}] ${errorDetails.category}: ${
        errorDetails.message
      }`,
      {
        details: errorDetails,
        originalError: error,
      }
    );
  }

  /**
   * Handle a critical error that needs attention
   * - Logs error
   * - Creates notification for administrators
   * - Returns false for easy chaining in try/catch blocks
   */
  static async handleCriticalError(
    error: Error | unknown,
    details: Partial<ErrorDetails> = {}
  ): Promise<boolean> {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Ensure this is marked as critical
    const errorDetails: ErrorDetails = {
      ...details,
      message: details.message || errorMessage,
      category: details.category || "database",
      severity: "critical",
      timestamp: new Date(),
    };

    // Log the error
    this.logError(error, errorDetails);

    try {
      // Create a notification for administrators
      await addDoc(collection(db, COLLECTIONS.NOTIFICATIONS), {
        title: `Critical Error: ${errorDetails.category}`,
        message: errorDetails.message,
        severity: "critical",
        category: "system_error",
        created_at: serverTimestamp(),
        metadata: {
          error_details: {
            category: errorDetails.category,
            source: errorDetails.source,
            patient_id: errorDetails.patientId,
            tb_code: errorDetails.tbCode,
          },
        },
        status: "Unread",
        // This notification is for administrators
        user_type: "admin",
      });
    } catch (notificationError) {
      // Don't let notification creation failure prevent error logging
      console.error("Failed to create error notification:", notificationError);
    }

    // Return false to make it easy to use in conditions
    return false;
  }

  /**
   * Handle standard errors in data operations
   * - Logs error
   * - Returns false for easy chaining
   */
  static handleDataError(
    error: Error | unknown,
    operation: string,
    details: Partial<ErrorDetails> = {}
  ): boolean {
    const errorDetails: ErrorDetails = {
      ...details,
      message: `Error during ${operation}: ${
        details.message ||
        (error instanceof Error ? error.message : String(error))
      }`,
      category: details.category || "database",
      severity: details.severity || "medium",
      source: details.source || "data_operation",
      timestamp: new Date(),
    };

    this.logError(error, errorDetails);

    // Return false to make it easy to use in conditions
    return false;
  }

  /**
   * Create a user-friendly error message from a technical error
   */
  static getUserFriendlyMessage(
    error: Error | unknown,
    fallbackMessage: string = "An unexpected error occurred. Please try again."
  ): string {
    if (!(error instanceof Error)) {
      return fallbackMessage;
    }

    // Map known error patterns to user-friendly messages
    if (
      error.message.includes("permission-denied") ||
      error.message.includes("unauthorized")
    ) {
      return "You don't have permission to perform this action.";
    }

    if (error.message.includes("not-found")) {
      return "The requested information could not be found.";
    }

    if (error.message.includes("network")) {
      return "Network connection issue. Please check your internet connection and try again.";
    }

    if (
      error.message.includes("deadline-exceeded") ||
      error.message.includes("timeout")
    ) {
      return "The operation timed out. Please try again.";
    }

    if (error.message.includes("already exists")) {
      return "This information already exists in the system.";
    }

    if (
      error.message.includes("invalid-argument") ||
      error.message.includes("validation")
    ) {
      return "The information provided is not valid. Please check your inputs and try again.";
    }

    // Default to fallback message for unknown errors
    return fallbackMessage;
  }
}
