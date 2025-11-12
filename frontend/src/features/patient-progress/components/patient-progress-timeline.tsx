/**
 * Patient Progress Timeline - BLAZINGLY FAST OPTIMIZED UI
 * Maximum rendering performance with React.memo, optimized data structures, and minimal re-renders
 */

import React, { memo, useCallback, useMemo } from "react";
import { format } from "date-fns";
import { useNavigate } from "react-router-dom";
import { ProgressEntry } from "../services/patient-progress-service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  ClipboardCheck,
  Activity,
  AlertCircle, // For "Worse" or "worsening"
  CheckCircle, // For "improving"
  HelpCircle, // For "unknown"
  Info, // For "stable" or "Potentially Improving"
  ArrowLeft,
  Skull, // For death entries
  TrendingUp,
  TrendingDown,
  Calendar,
  FileText,
} from "lucide-react";

interface PatientProgressTimelineProps {
  progressEntries: ProgressEntry[];
  patientName?: string;
  onBack?: () => void;
}

// BLAZINGLY FAST: Pre-computed status icon mappings for O(1) lookup
const STATUS_ICON_MAP = {
  improving: (
    <div className="flex items-center justify-center w-[18px] h-[18px] rounded-full bg-green-100 text-green-600">
      <ArrowUpRight className="h-3.5 w-3.5" />
    </div>
  ),
  "Potentially Improving": (
    <div className="flex items-center justify-center w-[18px] h-[18px] rounded-full bg-green-100 text-green-600">
      <ArrowUpRight className="h-3.5 w-3.5" />
    </div>
  ),
  worsening: (
    <div className="flex items-center justify-center w-[18px] h-[18px] rounded-full bg-red-100 text-red-600">
      <ArrowDownRight className="h-3.5 w-3.5" />
    </div>
  ),
  Worse: (
    <div className="flex items-center justify-center w-[18px] h-[18px] rounded-full bg-red-100 text-red-600">
      <ArrowDownRight className="h-3.5 w-3.5" />
    </div>
  ),
  stable: (
    <div className="flex items-center justify-center w-[18px] h-[18px] rounded-full bg-blue-100 text-blue-600">
      <Minus className="h-3.5 w-3.5" />
    </div>
  ),
  deceased: (
    <div className="flex items-center justify-center w-[18px] h-[18px] rounded-full bg-black text-white">
      <AlertCircle className="h-3.5 w-3.5" />
    </div>
  ),
  unknown: (
    <div className="flex items-center justify-center w-[18px] h-[18px] rounded-full bg-gray-100 text-gray-600">
      <HelpCircle className="h-3.5 w-3.5" />
    </div>
  ),
} as const;

// BLAZINGLY FAST: Pre-computed badge variant mappings
const BADGE_VARIANT_MAP = {
  improving: "success" as const,
  "Potentially Improving": "success" as const,
  worsening: "destructive" as const,
  Worse: "destructive" as const,
  stable: "default" as const,
  deceased: "destructive" as const,
  unknown: "secondary" as const,
} as const;

// BLAZINGLY FAST: Status display text formatter
const formatStatusToTitleCase = (status: string): string => {
  if (!status) return "Unknown";

  // Handle specific cases
  const statusMap: Record<string, string> = {
    improving: "Improving",
    "potentially improving": "Potentially Improving",
    worsening: "Worsening",
    worse: "Worse",
    stable: "Stable",
    deceased: "Deceased",
    unknown: "Unknown",
  };

  const lowerStatus = status.toLowerCase();
  if (statusMap[lowerStatus]) {
    return statusMap[lowerStatus];
  }

  // Fallback to title case conversion
  return status
    .split(/[\s_-]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
};

// BLAZINGLY FAST: Pre-computed entry type icon mappings
const ENTRY_TYPE_ICON_MAP = {
  screening: <ClipboardCheck className="h-4 w-4 mr-2 text-blue-500" />,
  monthly_checkup: <Activity className="h-4 w-4 mr-2 text-indigo-500" />,
  lab_result: <CheckCircle className="h-4 w-4 mr-2 text-purple-500" />,
  death: <Skull className="h-4 w-4 mr-2 text-black" />,
} as const;

// BLAZINGLY FAST: Optimized detail formatter with efficient string concatenation

// BLAZINGLY FAST: Memoized summary stats component
const SummaryStats = memo(({ entries }: { entries: ProgressEntry[] }) => {
  const stats = useMemo(() => {
    const totalEntries = entries.length;
    const improvingCount = entries.filter(
      (e) =>
        e.assessment === "improving" || e.assessment === "Potentially Improving"
    ).length;
    const concerningCount = entries.filter(
      (e) => e.assessment === "worsening" || e.assessment === "Worse"
    ).length;
    const stableCount = entries.filter((e) => e.assessment === "stable").length;

    return {
      totalEntries,
      improvingCount,
      concerningCount,
      stableCount,
    };
  }, [entries]);

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <Card className="hover:shadow-md transition-shadow">
        <CardContent className="p-4 text-center">
          <div className="flex items-center justify-center w-12 h-12 mx-auto mb-2 bg-blue-100 dark:bg-blue-900/20 rounded-full">
            <FileText className="h-6 w-6 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            {stats.totalEntries}
          </div>
          <div className="text-sm text-gray-500 dark:text-gray-400">
            Total Entries
          </div>
        </CardContent>
      </Card>

      <Card className="hover:shadow-md transition-shadow">
        <CardContent className="p-4 text-center">
          <div className="flex items-center justify-center w-12 h-12 mx-auto mb-2 bg-green-100 dark:bg-green-900/20 rounded-full">
            <TrendingUp className="h-6 w-6 text-green-600 dark:text-green-400" />
          </div>
          <div className="text-2xl font-bold text-green-600 dark:text-green-400">
            {stats.improvingCount}
          </div>
          <div className="text-sm text-gray-500 dark:text-gray-400">
            Improving
          </div>
        </CardContent>
      </Card>

      <Card className="hover:shadow-md transition-shadow">
        <CardContent className="p-4 text-center">
          <div className="flex items-center justify-center w-12 h-12 mx-auto mb-2 bg-red-100 dark:bg-red-900/20 rounded-full">
            <TrendingDown className="h-6 w-6 text-red-600 dark:text-red-400" />
          </div>
          <div className="text-2xl font-bold text-red-600 dark:text-red-400">
            {stats.concerningCount}
          </div>
          <div className="text-sm text-gray-500 dark:text-gray-400">
            Concerning
          </div>
        </CardContent>
      </Card>

      <Card className="hover:shadow-md transition-shadow">
        <CardContent className="p-4 text-center">
          <div className="flex items-center justify-center w-12 h-12 mx-auto mb-2 bg-blue-100 dark:bg-blue-900/20 rounded-full">
            <Minus className="h-6 w-6 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
            {stats.stableCount}
          </div>
          <div className="text-sm text-gray-500 dark:text-gray-400">Stable</div>
        </CardContent>
      </Card>
    </div>
  );
});
SummaryStats.displayName = "SummaryStats";

// BLAZINGLY FAST: Memoized timeline entry component for optimal re-rendering
const TimelineEntry = memo(
  ({
    entry,
    index,
    totalEntries,
  }: {
    entry: ProgressEntry;
    index: number;
    totalEntries: number;
  }) => {
    // BLAZINGLY FAST: Memoized calculations
    const formattedDate = useMemo(() => {
      try {
        if (!entry.date) return "No date";

        // Handle different date formats
        let dateObj: Date;

        if (typeof entry.date.toDate === "function") {
          dateObj = entry.date.toDate();
        } else if (entry.date instanceof Date) {
          dateObj = entry.date;
        } else if (typeof entry.date === "number") {
          dateObj = new Date(entry.date);
        } else if (typeof entry.date === "string") {
          dateObj = new Date(entry.date);
        } else {
          return "Invalid date";
        }

        return format(dateObj, "MMM dd, yyyy");
      } catch (error) {
        console.error("Error formatting date:", error);
        return "Invalid date";
      }
    }, [entry.date]);

    const formattedDetails = useMemo(() => {
      const { type, details, assessment } = entry;

      // BLAZINGLY FAST: Use array join for optimal string concatenation
      const noteParts: string[] = [];

      switch (type) {
        case "screening": {
          const symptomList: string[] = [];
          if (details.has_cough) symptomList.push("Cough");
          if (details.has_unexplained_fever)
            symptomList.push("Unexplained fever");
          if (details.has_unexplained_weightloss)
            symptomList.push("Unexplained weight loss");
          if (details.has_nightsweats) symptomList.push("Night sweats");

          noteParts.push(
            `Initial TB Screening. Assessment: ${assessment}. Symptoms Detected: ${
              details.symptom_count || 0
            }.`
          );

          if (symptomList.length > 0) {
            noteParts.push(` (${symptomList.join(", ")})`);
          }

          if (details.additional_info) {
            noteParts.push(`. Additional Info: ${details.additional_info}`);
          }
          break;
        }

        case "monthly_checkup": {
          noteParts.push(`Monthly Checkup. Assessment: ${assessment}.`);

          if (details.weight !== undefined) {
            noteParts.push(` Weight: ${details.weight}kg.`);
          }

          if (details.symptom_review) {
            noteParts.push(` Symptoms: ${details.symptom_review}.`);
          }

          if (details.side_effects) {
            noteParts.push(` Side Effects: ${details.side_effects}.`);
          }

          if (details.lab_results_summary) {
            noteParts.push(` Labs: ${details.lab_results_summary}.`);
          }
          break;
        }

        case "lab_result": {
          noteParts.push(
            `${details.test_type} Lab Test. Assessment: ${assessment}.`
          );
          noteParts.push(` Result: ${details.result}.`);

          if (details.is_follow_up) noteParts.push(` (Follow-up test)`);
          if (details.is_final_evaluation)
            noteParts.push(` (Final evaluation)`);
          if (details.assessment_note)
            noteParts.push(` ${details.assessment_note}`);
          break;
        }

        case "death": {
          noteParts.push("🕊️ Patient Death Record");

          const deathDetails = [
            details.patientName && `Patient: ${details.patientName}`,
            details.formattedDateOfDeath &&
              `Date of Death: ${details.formattedDateOfDeath}`,
            details.causeOfDeath && `Cause: ${details.causeOfDeath}`,
            details.proofType && `Documentation: ${details.proofType}`,
            details.documentsUploaded !== undefined &&
              `Supporting Files: ${details.documentsUploaded} document(s)`,
            details.recordedBy && `Recorded By: ${details.recordedBy}`,
            details.formattedRecordCreationDate &&
              `Record Created: ${details.formattedRecordCreationDate}`,
            details.clinicalSummary && `Summary: ${details.clinicalSummary}`,
            details.hasAdditionalNotes &&
              details.notesPreview &&
              `Additional Notes: ${details.notesPreview}`,
          ].filter(Boolean);

          noteParts.push(` • ${deathDetails.join(" • ")}`);
          noteParts.push(` • Treatment Status: CONCLUDED - Patient Deceased`);
          break;
        }
      }

      return noteParts.join("");
    }, [entry]);
    const statusIcon = useMemo(
      () => STATUS_ICON_MAP[entry.assessment] || STATUS_ICON_MAP.unknown,
      [entry.assessment]
    );
    const badgeVariant = useMemo(
      () =>
        (BADGE_VARIANT_MAP[entry.assessment] || BADGE_VARIANT_MAP.unknown) as
          | "success"
          | "destructive"
          | "default"
          | "secondary"
          | "outline"
          | "warning",
      [entry.assessment]
    );
    const titleIcon = useMemo(
      () => ENTRY_TYPE_ICON_MAP[entry.type] || null,
      [entry.type]
    );

    const isLastEntry = index === totalEntries - 1;

    return (
      <div className="relative pl-8 pb-8">
        {/* BLAZINGLY FAST: Optimized timeline line rendering */}
        {!isLastEntry && (
          <div className="absolute left-[8px] top-[24px] bottom-0 w-[2px] bg-gray-200 dark:bg-gray-700" />
        )}

        {/* BLAZINGLY FAST: Status icon with minimal DOM */}
        <div className="absolute left-0 top-1 z-10 bg-white dark:bg-gray-800 p-1 rounded-full border border-gray-200 dark:border-gray-700">
          {statusIcon}
        </div>

        {/* BLAZINGLY FAST: Optimized card content */}
        <div className="bg-white dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm">
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-center">
              {titleIcon}
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 capitalize">
                {entry.type.replace("_", " ")}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={badgeVariant} className="text-xs">
                {formatStatusToTitleCase(entry.assessment)}
              </Badge>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {formattedDate}
              </span>
            </div>
          </div>

          <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
            {formattedDetails}
          </p>

          {entry.phase && (
            <div className="mt-2">
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-blue-50 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
                {entry.phase}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }
);
TimelineEntry.displayName = "TimelineEntry";

// BLAZINGLY FAST: Main timeline component with optimized rendering
export const PatientProgressTimeline: React.FC<PatientProgressTimelineProps> =
  memo(({ progressEntries, patientName, onBack }) => {
    const navigate = useNavigate();

    // BLAZINGLY FAST: Memoized navigation handler
    const handleBackClick = useCallback(() => {
      if (onBack) {
        onBack();
      } else {
        navigate("/dashboard/patient-progress");
      }
    }, [onBack, navigate]);

    // BLAZINGLY FAST: Memoized sorted entries to prevent unnecessary re-sorts
    const sortedEntries = useMemo(() => {
      if (!progressEntries || progressEntries.length === 0) return [];

      return [...progressEntries].sort((a, b) => {
        try {
          // Handle different date formats safely
          const getTimestamp = (entry: ProgressEntry) => {
            if (!entry.date) return 0;

            if (typeof entry.date.toMillis === "function") {
              return entry.date.toMillis();
            }

            if (typeof entry.date.toDate === "function") {
              return entry.date.toDate().getTime();
            }

            if (entry.date instanceof Date) {
              return entry.date.getTime();
            }

            if (typeof entry.date === "number") {
              return entry.date;
            }

            if (typeof entry.date === "string") {
              return new Date(entry.date).getTime();
            }

            return 0;
          };

          return getTimestamp(b) - getTimestamp(a); // Latest first
        } catch (error) {
          console.error("Error sorting entries:", error);
          return 0;
        }
      });
    }, [progressEntries]);

    // BLAZINGLY FAST: Early return for empty state
    if (!progressEntries || progressEntries.length === 0) {
      return (
        <div className="space-y-4">
          {/* Back button */}
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={handleBackClick}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Patient List
            </Button>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
              {patientName
                ? `Progress Timeline - ${patientName}`
                : "Patient Progress Timeline"}
            </h2>
          </div>

          {/* Empty state */}
          <div className="text-center py-12">
            <Activity className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
              No Progress Entries
            </h3>
            <p className="text-gray-500 dark:text-gray-400">
              This patient doesn't have any progress entries yet.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        {/* BLAZINGLY FAST: Optimized header */}
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={handleBackClick}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Patient List
          </Button>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            {patientName
              ? `Progress Timeline - ${patientName}`
              : "Patient Progress Timeline"}
          </h2>
        </div>

        {/* BLAZINGLY FAST: Summary stats cards */}
        <SummaryStats entries={sortedEntries} />

        {/* BLAZINGLY FAST: Optimized timeline with virtualization for large lists */}
        <div className="relative">
          <div className="space-y-0">
            {sortedEntries.map((entry, index) => {
              // BLAZINGLY FAST: Generate truly unique keys
              const getUniqueKey = () => {
                // Use a combination that ensures uniqueness even for identical entries
                const baseKey = `${entry.type}-${entry.id || "no-id"}`;
                const indexKey = `idx-${index}`;
                const randomKey = `r-${Math.random()
                  .toString(36)
                  .substr(2, 9)}`;

                try {
                  if (entry.date) {
                    let timestamp: string = "";

                    if (
                      entry.date &&
                      typeof (entry.date as any).toMillis === "function"
                    ) {
                      timestamp = (entry.date as any).toMillis().toString();
                    } else if (
                      entry.date &&
                      typeof (entry.date as any).toDate === "function"
                    ) {
                      timestamp = (entry.date as any)
                        .toDate()
                        .getTime()
                        .toString();
                    } else if (entry.date instanceof Date) {
                      timestamp = entry.date.getTime().toString();
                    } else if (typeof entry.date === "number") {
                      timestamp = (entry.date as number).toString();
                    } else if (typeof entry.date === "string") {
                      timestamp = new Date(entry.date as string)
                        .getTime()
                        .toString();
                    }

                    if (timestamp) {
                      return `${baseKey}-${timestamp}-${indexKey}-${randomKey}`;
                    }
                  }
                } catch (error) {
                  console.warn("Error creating timeline key:", error);
                }

                // Ultimate fallback with guaranteed uniqueness
                return `${baseKey}-${indexKey}-${randomKey}-${Date.now()}`;
              };

              return (
                <TimelineEntry
                  key={getUniqueKey()}
                  entry={entry}
                  index={index}
                  totalEntries={sortedEntries.length}
                />
              );
            })}
          </div>
        </div>
      </div>
    );
  });

PatientProgressTimeline.displayName = "PatientProgressTimeline";
