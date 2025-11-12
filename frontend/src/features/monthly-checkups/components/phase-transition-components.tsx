import React from "react";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Info, AlertTriangle, AlertCircle } from "lucide-react";
import { TREATMENT_PHASE_CONFIG } from "../../treatment-plan/config/phase-transition-config";

// Interface for phase transition guidance props
interface PhaseTransitionGuidanceProps {
  checkupMonth: number;
  currentPhase: string;
  sputumRequired?: boolean;
}

// Interface for critical checkpoint panel props
interface CriticalCheckupPanelProps {
  children: React.ReactNode;
  severity?: "info" | "warning" | "critical";
  title?: string;
}

/**
 * Component that provides guidance on phase transitions based on checkup month and current phase
 */
export function PhaseTransitionGuidance({
  checkupMonth,
  currentPhase,
  sputumRequired = false,
}: PhaseTransitionGuidanceProps) {
  // Get configuration for current phase
  const phaseConfig = TREATMENT_PHASE_CONFIG[currentPhase];
  if (!phaseConfig) return null;

  // Find the checkup configuration for this month
  const checkupConfig = phaseConfig.requiredCheckups.find(
    (c) => c.month === checkupMonth
  );
  if (!checkupConfig) return null;

  // No special guidance needed if not a transition point
  if (!checkupConfig.transitionCriteria) return null;

  // Generate guidance text based on phase and month
  let guidanceText = "";
  let actionText = "";

  if (currentPhase === "intensive" && checkupMonth === 2) {
    guidanceText =
      "This Month 2 checkup is a critical decision point in TB treatment.";
    actionText =
      "If the sputum test is negative, the patient will advance to the continuation phase. If positive, the intensive phase will be extended for 2 months.";
  } else if (currentPhase === "intensive_extension" && checkupMonth === 2) {
    guidanceText = "This is the end of the intensive phase extension.";
    actionText =
      "If sputum is now negative, the patient can proceed to continuation phase. If still positive, this may indicate treatment failure requiring clinical review.";
  } else if (currentPhase === "continuation" && checkupMonth === 4) {
    guidanceText =
      "This is the final checkup for the standard TB treatment regimen.";
    actionText =
      "A negative sputum test will indicate treatment success and cure. A positive result may indicate treatment failure.";
  }

  return (
    <Alert className="mb-4">
      <Info className="h-4 w-4" />
      <AlertTitle>Phase Transition Guidance</AlertTitle>
      <AlertDescription>
        <p className="mb-1">{guidanceText}</p>
        <p className="text-sm text-muted-foreground">{actionText}</p>

        {sputumRequired && (
          <div className="mt-2 text-sm font-semibold text-amber-600 dark:text-amber-400">
            Sputum test required for phase transition decision
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}

/**
 * Component that provides a highlighted panel for critical checkups
 */
export function CriticalCheckupPanel({
  children,
  severity = "warning",
  title = "Critical Checkpoint",
}: CriticalCheckupPanelProps) {
  return (
    <Card
      className={`mb-6 border-2 ${
        severity === "critical"
          ? "border-red-500 bg-red-50 dark:bg-red-950/20"
          : severity === "warning"
          ? "border-amber-500 bg-amber-50 dark:bg-amber-950/20"
          : "border-blue-500 bg-blue-50 dark:bg-blue-950/20"
      }`}
    >
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <AlertTriangle
            className={`h-5 w-5 ${
              severity === "critical"
                ? "text-red-500"
                : severity === "warning"
                ? "text-amber-500"
                : "text-blue-500"
            }`}
          />
          <CardTitle
            className={`text-base ${
              severity === "critical"
                ? "text-red-700 dark:text-red-300"
                : severity === "warning"
                ? "text-amber-700 dark:text-amber-300"
                : "text-blue-700 dark:text-blue-300"
            }`}
          >
            {title}
          </CardTitle>
        </div>
        <CardDescription className="text-sm">
          This checkup requires special attention as it determines the next
          phase of treatment
        </CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/**
 * Component that renders a highlighted field for critical inputs
 */
export function CriticalField({
  children,
  label,
  helperText,
}: {
  children: React.ReactNode;
  label: string;
  helperText?: string;
}) {
  return (
    <div className="border-l-4 border-amber-400 pl-3 py-1 mb-4">
      <div className="flex items-center gap-2 mb-1">
        <span className="font-medium text-amber-700 dark:text-amber-400">
          {label}
        </span>
        <Badge
          variant="outline"
          className="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
        >
          Critical
        </Badge>
      </div>
      {helperText && (
        <p className="text-sm text-muted-foreground mb-2">{helperText}</p>
      )}
      {children}
    </div>
  );
}
