import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { MarkDeceasedModal } from "@/features/patient/components/mark-deceased-modal";
import { Patient } from "../patient-schema";
import { useAuth } from "@/hooks/use-auth";
import { hasPermission, UserRole } from "@/features/auth/role-access-control";
import { cn } from "@/lib/utils";

interface MarkDeceasedButtonProps {
  patient: Patient;
  onSuccess?: () => void;
  variant?: "destructive" | "outline" | "secondary" | "ghost";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
}

export function MarkDeceasedButton({
  patient,
  onSuccess,
  variant = "destructive",
  size = "default",
  className = "",
}: MarkDeceasedButtonProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { user } = useAuth();

  // Check if the patient is already marked as deceased
  const isDeceased = patient.status === "deceased";

  // Determine if the current user has permission to mark a patient as deceased
  // This is an "update" action on the "patient" resource.
  const canMarkAsDeceased = hasPermission(
    user?.userType as UserRole,
    "patient",
    "update"
  );

  // Do not render the button if already deceased OR if the user lacks permission
  if (isDeceased || !canMarkAsDeceased) {
    return null;
  }

  // Base button styles
  const baseButtonStyles =
    "inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed";

  // Variant styles (simplified for "destructive")
  let variantStyles = "";
  if (variant === "destructive") {
    variantStyles =
      "bg-destructive text-destructive-foreground hover:bg-destructive/90";
  } else {
    // Default/fallback styling if other variants are needed later
    variantStyles = "bg-primary text-primary-foreground hover:bg-primary/90";
  }

  // Size styles (simplified)
  let sizeStyles = "h-10 px-4 py-2"; // Default size
  if (size === "sm") {
    sizeStyles = "h-9 rounded-md px-3";
  } else if (size === "lg") {
    sizeStyles = "h-11 rounded-md px-8";
  }

  return (
    <>
      <button
        type="button"
        className={cn(baseButtonStyles, variantStyles, sizeStyles, className)}
        onClick={() => setIsModalOpen(true)}
        title={
          !canMarkAsDeceased
            ? "You do not have permission"
            : "Mark patient as deceased"
        }
        disabled={!canMarkAsDeceased} // Also explicitly disable if somehow rendered
      >
        <AlertTriangle className="mr-2 h-4 w-4" />
        Mark as Deceased
      </button>

      {isModalOpen && (
        <MarkDeceasedModal
          patient={patient}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSuccess={() => {
            setIsModalOpen(false);
            if (onSuccess) onSuccess();
          }}
        />
      )}
    </>
  );
}
