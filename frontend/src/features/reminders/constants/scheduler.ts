import { StatusMetadata, CacheConfig } from "../types/scheduler";

// ============================================================================
// STATUS METADATA MAPPING
// ============================================================================

export const STATUS_META_MAP = new Map<string, StatusMetadata>([
  [
    "completed",
    {
      color: "var(--green-500, #10b981)",
      iconName: "check-circle",
      label: "Completed",
      badge: "success",
    },
  ],
  [
    "missed",
    {
      color: "var(--red-500, #ef4444)",
      iconName: "x",
      label: "Missed",
      badge: "destructive",
    },
  ],
  [
    "pending",
    {
      color: "var(--yellow-500, #f59e0b)",
      iconName: "clock",
      label: "Pending",
      badge: "warning",
    },
  ],
  [
    "for review",
    {
      color: "var(--blue-500, #3b82f6)",
      iconName: "alert-octagon",
      label: "For Review",
      badge: "secondary",
    },
  ],
  [
    "invalid",
    {
      color: "var(--gray-500, #6b7280)",
      iconName: "x-circle",
      label: "Invalid",
      badge: "outline",
    },
  ],
]);

// Default status metadata for unknown statuses
export const DEFAULT_STATUS_META: StatusMetadata = {
  color: "var(--gray-400, #9ca3af)",
  iconName: "alert-circle",
  label: "Unknown",
  badge: "default",
};

// ============================================================================
// REMINDER TYPE OPTIONS
// ============================================================================

export const MEDICATION_STATUS_OPTIONS = [
  { value: "taken", label: "Taken" },
  { value: "missed", label: "Missed" },
  { value: "partial", label: "Partial" },
  { value: "delayed", label: "Delayed" },
] as const;

export const REMINDER_TYPE_OPTIONS = [
  { value: "Medication", label: "Medication" },
  { value: "MonthlyCheckup", label: "Monthly Checkup" },
  { value: "Refill", label: "Refill" },
  { value: "Lab", label: "Lab Test" },
] as const;

export const REMINDER_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "completed", label: "Completed" },
  { value: "missed", label: "Missed" },
  { value: "for review", label: "For Review" },
  { value: "invalid", label: "Invalid" },
] as const;

// ============================================================================
// HOLIDAY COLORS AND MAPPINGS
// ============================================================================

export const HOLIDAY_COLORS = {
  // National holidays (Philippine)
  NATIONAL_REGULAR: "#dc2626",
  NATIONAL_SPECIAL_NON_WORKING: "#2563eb",
  NATIONAL_SPECIAL_WORKING: "#7c3aed",

  // Regional holidays
  REGIONAL_REGULAR: "#ea580c",
  REGIONAL_SPECIAL_NON_WORKING: "#0891b2",
  REGIONAL_SPECIAL_WORKING: "#9333ea",
  REGIONAL_DEFAULT: "#f59e0b",

  // Local holidays
  LOCAL_REGULAR: "#16a34a",
  LOCAL_SPECIAL_NON_WORKING: "#059669",
  LOCAL_SPECIAL_WORKING: "#0d9488",
  LOCAL_DEFAULT: "#10b981",

  // Custom holidays
  CUSTOM: "#6b7280",

  // Default fallback
  DEFAULT: "#6b7280",
} as const;

export const HOLIDAY_TYPE_LABELS = {
  regular: "Regular Holiday",
  special_non_working: "Special Non-Working",
  special_working: "Special Working Day",
  custom: "Custom Holiday",
} as const;

// ============================================================================
// PERFORMANCE OPTIMIZATION CONSTANTS
// ============================================================================

export const CACHE_CONFIG: Record<string, CacheConfig> = {
  DATE_CONVERSION: {
    maxSize: 1000,
    ttl: 5 * 60 * 1000, // 5 minutes
  },
  STATUS_META: {
    maxSize: 50,
    ttl: 10 * 60 * 1000, // 10 minutes
  },
  REMINDER_TYPE_ICONS: {
    maxSize: 20,
    ttl: 15 * 60 * 1000, // 15 minutes
  },
  TYPE_FORMATTING: {
    maxSize: 100,
    ttl: 10 * 60 * 1000, // 10 minutes
  },
  SEARCHABLE_TEXT: {
    maxSize: 500,
    ttl: 5 * 60 * 1000, // 5 minutes
  },
} as const;

export const PERFORMANCE_THRESHOLDS = {
  DEBOUNCE_DELAY: 300,
  VIRTUAL_SCROLL_THRESHOLD: 100,
  BATCH_SIZE: 50,
  MAX_CONCURRENT_OPERATIONS: 3,
} as const;

// ============================================================================
// WEIGHT VALIDATION CONSTANTS (TB Patient Specific)
// ============================================================================

export const WEIGHT_VALIDATION = {
  // Weight loss thresholds (percentage)
  WARNING_THRESHOLD: 5, // 5% weight loss
  CRITICAL_THRESHOLD: 10, // 10% weight loss

  // Time periods for weight change assessment
  RAPID_LOSS_DAYS: 30, // Within 30 days
  CONCERNING_LOSS_DAYS: 90, // Within 90 days

  // Minimum weight values
  MIN_ADULT_WEIGHT: 30, // kg
  MIN_CHILD_WEIGHT: 10, // kg

  // Maximum reasonable weight values
  MAX_REASONABLE_WEIGHT: 300, // kg
} as const;

// ============================================================================
// VIDEO UPLOAD CONSTANTS
// ============================================================================

export const VIDEO_UPLOAD = {
  MAX_FILE_SIZE: 100 * 1024 * 1024, // 100MB
  ALLOWED_TYPES: ["video/mp4", "video/webm", "video/ogg"],
  MAX_DURATION: 300, // 5 minutes in seconds
  QUALITY_SETTINGS: {
    width: 1280,
    height: 720,
    bitrate: 2000000, // 2Mbps
  },
} as const;

// ============================================================================
// CALENDAR CONFIGURATION
// ============================================================================

export const CALENDAR_CONFIG = {
  ASPECT_RATIO: 1.35,
  DAY_MAX_EVENTS: 3,
  EVENT_MIN_HEIGHT: 72,
  RERENDER_DELAY: 0,
  EVENT_MAX_STACK: 5,
  LONG_PRESS_DELAY: 500,
} as const;

// ============================================================================
// SPUTUM TEST REQUIREMENTS
// ============================================================================

export const SPUTUM_REQUIREMENTS = {
  // Months requiring sputum tests during intensive phase
  INTENSIVE_PHASE_MONTHS: [2, 3],

  // Months requiring sputum tests during continuation phase
  CONTINUATION_PHASE_MONTHS: [5, 6],

  // Critical checkpoints requiring mandatory sputum tests
  CRITICAL_CHECKPOINTS: [2, 5, 6],

  // Reasons for sputum tests
  REASONS: {
    ROUTINE_MONITORING: "Routine monitoring",
    PHASE_TRANSITION: "Phase transition assessment",
    TREATMENT_COMPLETION: "Treatment completion assessment",
    CLINICAL_CONCERN: "Clinical concern",
  },
} as const;

// ============================================================================
// PHASE TRANSITION CONSTANTS
// ============================================================================

export const PHASE_TRANSITIONS = {
  // Intensive to continuation phase transition
  INTENSIVE_TO_CONTINUATION: {
    MINIMUM_MONTHS: 2,
    REQUIRED_SPUTUM_NEGATIVE: true,
    REQUIRED_ADHERENCE_RATE: 80, // 80% minimum adherence
  },

  // Treatment completion criteria
  TREATMENT_COMPLETION: {
    MINIMUM_TOTAL_MONTHS: 6,
    REQUIRED_CONTINUATION_MONTHS: 4,
    REQUIRED_FINAL_SPUTUM_NEGATIVE: true,
    REQUIRED_ADHERENCE_RATE: 85, // 85% minimum adherence
  },

  // Phase extension criteria
  PHASE_EXTENSION: {
    MAX_INTENSIVE_EXTENSION: 1, // Maximum 1 month extension
    SPUTUM_POSITIVE_THRESHOLD: 2, // Extend if positive at month 2
    POOR_ADHERENCE_THRESHOLD: 70, // Extend if adherence below 70%
  },
} as const;

// ============================================================================
// ERROR MESSAGES
// ============================================================================

export const ERROR_MESSAGES = {
  WEIGHT_VALIDATION: {
    RAPID_LOSS:
      "Significant weight loss detected. Please review patient condition.",
    CRITICAL_LOSS:
      "Critical weight loss detected. Immediate medical attention required.",
    INVALID_WEIGHT: "Invalid weight value. Please enter a valid weight.",
    MISSING_PREVIOUS_WEIGHT:
      "Previous weight data not available for comparison.",
  },

  VIDEO_UPLOAD: {
    FILE_TOO_LARGE: "Video file is too large. Maximum size is 100MB.",
    INVALID_FORMAT: "Invalid video format. Please use MP4, WebM, or OGG.",
    UPLOAD_FAILED: "Video upload failed. Please try again.",
    DURATION_TOO_LONG: "Video is too long. Maximum duration is 5 minutes.",
  },

  FORM_VALIDATION: {
    REQUIRED_FIELD: "This field is required.",
    INVALID_DATE: "Please enter a valid date.",
    INVALID_TIME: "Please enter a valid time.",
    FUTURE_DATE_NOT_ALLOWED: "Future dates are not allowed for this field.",
  },

  NETWORK: {
    CONNECTION_ERROR: "Network connection error. Please check your connection.",
    SERVER_ERROR: "Server error occurred. Please try again later.",
    TIMEOUT: "Request timed out. Please try again.",
  },
} as const;

// ============================================================================
// SUCCESS MESSAGES
// ============================================================================

export const SUCCESS_MESSAGES = {
  REMINDER_UPDATED: "Reminder updated successfully.",
  MEDICATION_RECORDED: "Medication intake recorded successfully.",
  CHECKUP_COMPLETED: "Monthly checkup completed successfully.",
  BULK_UPDATE_COMPLETED: "Bulk update completed successfully.",
  VIDEO_UPLOADED: "Video uploaded successfully.",
  PHASE_TRANSITION: "Phase transition processed successfully.",
} as const;

// ============================================================================
// ICON MAPPINGS
// ============================================================================

export const REMINDER_TYPE_ICONS = new Map<string, string>([
  ["medication", "pill"],
  ["medicationintake", "pill"],
  ["monthlycheckup", "calendar"],
  ["refill", "package"],
  ["lab", "test-tube"],
]);

export const DEFAULT_REMINDER_ICON = "alert-circle";

// ============================================================================
// NOTIFICATION TIMING
// ============================================================================

export const NOTIFICATION_TIMING = {
  TOAST_DURATION: 5000, // 5 seconds
  SUCCESS_TOAST_DURATION: 3000, // 3 seconds
  ERROR_TOAST_DURATION: 8000, // 8 seconds
  AUTO_SAVE_DELAY: 2000, // 2 seconds
} as const;
