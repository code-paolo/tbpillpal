import { processMissedDoses } from "./process-missed-doses";
import { checkPhaseTransitions } from "./check-phase-transitions";
import { ErrorHandler } from "../../utilities/error-handler";

// Firebase cloud functions should be configured to run these jobs
// This local implementation is for development and testing

// In-memory interval references
let missedDosesIntervalId: NodeJS.Timeout | null = null;
let phaseTransitionsIntervalId: NodeJS.Timeout | null = null;

/**
 * Start all scheduled tasks with specified intervals
 */
export function startScheduledTasks() {
  // Start missed doses check every 30 minutes (in production, use cloud functions with pubsub)
  startMissedDosesCheck(30 * 60 * 1000); // 30 minutes in milliseconds

  // Start phase transitions check once every day
  startPhaseTransitionsCheck(24 * 60 * 60 * 1000); // 24 hours in milliseconds

  console.log("Scheduled tasks started");
}

/**
 * Stop all scheduled tasks
 */
export function stopScheduledTasks() {
  if (missedDosesIntervalId) {
    clearInterval(missedDosesIntervalId);
    missedDosesIntervalId = null;
  }

  if (phaseTransitionsIntervalId) {
    clearInterval(phaseTransitionsIntervalId);
    phaseTransitionsIntervalId = null;
  }

  console.log("Scheduled tasks stopped");
}

/**
 * Start the missed doses check at specified interval
 */
export function startMissedDosesCheck(intervalMs: number) {
  // Clear any existing interval
  if (missedDosesIntervalId) {
    clearInterval(missedDosesIntervalId);
  }

  // Run once immediately
  processMissedDoses().catch((error) => {
    ErrorHandler.logError(error, {
      category: "medication",
      message: "Error in initial missed doses check",
      severity: "high",
    });
  });

  // Schedule recurring execution
  missedDosesIntervalId = setInterval(() => {
    processMissedDoses().catch((error) => {
      ErrorHandler.logError(error, {
        category: "medication",
        message: "Error in scheduled missed doses check",
        severity: "high",
      });
    });
  }, intervalMs);

  console.log(
    `Missed doses check scheduled to run every ${
      intervalMs / (60 * 1000)
    } minutes`
  );
}

/**
 * Start the phase transitions check at specified interval
 */
export function startPhaseTransitionsCheck(intervalMs: number) {
  // Clear any existing interval
  if (phaseTransitionsIntervalId) {
    clearInterval(phaseTransitionsIntervalId);
  }

  // Run once immediately
  checkPhaseTransitions().catch((error) => {
    ErrorHandler.logError(error, {
      category: "treatment",
      message: "Error in initial phase transitions check",
      severity: "high",
    });
  });

  // Schedule recurring execution
  phaseTransitionsIntervalId = setInterval(() => {
    checkPhaseTransitions().catch((error) => {
      ErrorHandler.logError(error, {
        category: "treatment",
        message: "Error in scheduled phase transitions check",
        severity: "high",
      });
    });
  }, intervalMs);

  console.log(
    `Phase transitions check scheduled to run every ${
      intervalMs / (60 * 60 * 1000)
    } hours`
  );
}

// Add this initialization to app.tsx or similar app initialization
// Example:
// useEffect(() => {
//   startScheduledTasks();
//   return () => stopScheduledTasks();
// }, []);
