import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  CheckCircle,
  AlertTriangle,
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Shield,
  Stethoscope,
  Heart,
  UserCheck,
  Building2,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// Type definitions for user data confirmation
interface UserConfirmationData {
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  suffix?: string;
  sex?: "Male" | "Female";
  birth_date?: string;
  email_address?: string;
  contact_number?: string;
  user_type?: "admin" | "healthcare_worker" | "patient";
  password?: string;
  confirm_password?: string;
  house_no?: string;
  street?: string;
  barangay?: string;
  city?: string;
  province?: string;
}

interface ConfirmationModalProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  userData: UserConfirmationData;
  mode: "create" | "edit";
  isLoading?: boolean;
}

// User type configuration for display
const USER_TYPE_CONFIG = {
  patient: {
    label: "Patient",
    description: "Individual receiving TB treatment and care services",
    icon: Heart,
    color: "bg-green-100 text-green-800 border-green-200",
    bgGradient: "from-green-50 to-emerald-50",
  },
  healthcare_worker: {
    label: "Healthcare Worker",
    description: "Medical professional providing TB care and treatment",
    icon: Stethoscope,
    color: "bg-blue-100 text-blue-800 border-blue-200",
    bgGradient: "from-blue-50 to-cyan-50",
  },
  admin: {
    label: "Administrator",
    description: "System administrator with full access and management rights",
    icon: UserCheck,
    color: "bg-purple-100 text-purple-800 border-purple-200",
    bgGradient: "from-purple-50 to-violet-50",
  },
} as const;

// Helper function to format user's full name
function formatFullName(userData: UserConfirmationData): string {
  const { first_name, middle_name, last_name, suffix } = userData;
  let fullName = `${first_name || ""}`;

  if (middle_name && middle_name.trim()) {
    fullName += ` ${middle_name}`;
  }

  fullName += ` ${last_name || ""}`;

  if (suffix && suffix !== "none" && suffix.trim()) {
    fullName += ` ${suffix}`;
  }

  return fullName.trim();
}

// Helper function to format address
function formatAddress(userData: UserConfirmationData): string {
  const { house_no, street, barangay, city, province } = userData;
  return `${house_no || ""} ${street || ""}, ${barangay || ""}, ${
    city || ""
  }, ${province || ""}`;
}

// Helper function to format birth date for display
function formatBirthDate(birthDate: string): string {
  try {
    const date = new Date(birthDate);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return birthDate;
  }
}

// Information display component for consistent styling
interface InfoItemProps {
  icon: React.ElementType;
  label: string;
  value: string;
  iconColor?: string;
}

function InfoItem({
  icon: Icon,
  label,
  value,
  iconColor = "text-muted-foreground",
}: InfoItemProps) {
  return (
    <div className="flex items-start gap-3 py-2">
      <div className="flex-shrink-0 mt-0.5">
        <Icon className={cn("h-4 w-4", iconColor)} />
      </div>
      <div className="flex-grow min-w-0">
        <p className="text-sm font-medium text-foreground/70 mb-1">{label}</p>
        <p className="text-sm text-foreground break-words">{value}</p>
      </div>
    </div>
  );
}

export function ConfirmationModal({
  isOpen,
  onConfirm,
  onCancel,
  userData,
  mode,
  isLoading = false,
}: ConfirmationModalProps) {
  const userTypeConfig = USER_TYPE_CONFIG[userData.user_type || "patient"];
  const UserTypeIcon = userTypeConfig.icon;
  const fullName = formatFullName(userData);
  const fullAddress = formatAddress(userData);
  const formattedBirthDate = formatBirthDate(userData.birth_date || "");

  // Prevent dialog from closing on backdrop click or escape key
  const handleOpenChange = (open: boolean) => {
    // Only allow closing through the cancel button
    if (!open && !isLoading) {
      onCancel();
    }
  };

  // Handle confirmation with toast feedback
  const handleConfirmWithToast = () => {
    toast.info("Processing user information...", {
      description: `${
        mode === "create" ? "Creating" : "Updating"
      } user account with the provided details.`,
      duration: 2000,
    });
    onConfirm();
  };

  // Handle cancellation with toast feedback
  const handleCancelWithToast = () => {
    toast.warning("Operation cancelled", {
      description: `User ${
        mode === "create" ? "creation" : "update"
      } has been cancelled.`,
      duration: 3000,
    });
    onCancel();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange} modal={true}>
      <DialogContent
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="text-center pb-6">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 border border-blue-200">
            <AlertTriangle className="h-8 w-8 text-blue-600" />
          </div>
          <DialogTitle className="text-xl font-bold text-foreground">
            {mode === "create"
              ? "Confirm User Creation"
              : "Confirm User Update"}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground mt-2">
            Please review the information below carefully before proceeding.
            {mode === "create"
              ? " Once created, the user will be added to the system and can access their account."
              : " The user's information will be updated with the details shown below."}
          </DialogDescription>
        </DialogHeader>

        {/* User Information Display */}
        <div className="space-y-6">
          {/* User Type Badge */}
          <div className="flex justify-center">
            <Badge
              variant="outline"
              className={cn(
                "px-4 py-2 text-sm font-medium flex items-center gap-2",
                userTypeConfig.color
              )}
            >
              <UserTypeIcon className="h-4 w-4" />
              {userTypeConfig.label}
            </Badge>
          </div>

          {/* Personal Information Section */}
          <div className="bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900 rounded-lg p-4 border">
            <div className="flex items-center gap-2 mb-4">
              <User className="h-5 w-5 text-primary" />
              <h3 className="font-semibold text-foreground">
                Personal Information
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InfoItem
                icon={User}
                label="Full Name"
                value={fullName}
                iconColor="text-blue-600"
              />
              <InfoItem
                icon={Calendar}
                label="Date of Birth"
                value={formattedBirthDate}
                iconColor="text-green-600"
              />
              <InfoItem
                icon={User}
                label="Sex"
                value={userData.sex || "Not specified"}
                iconColor="text-purple-600"
              />
              <InfoItem
                icon={Shield}
                label="User Type"
                value={userTypeConfig.label}
                iconColor="text-orange-600"
              />
            </div>
          </div>

          {/* Contact Information Section */}
          <div className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-lg p-4 border border-blue-200">
            <div className="flex items-center gap-2 mb-4">
              <Phone className="h-5 w-5 text-blue-600" />
              <h3 className="font-semibold text-foreground">
                Contact Information
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InfoItem
                icon={Mail}
                label="Email Address"
                value={userData.email_address || "Not provided"}
                iconColor="text-blue-600"
              />
              <InfoItem
                icon={Phone}
                label="Phone Number"
                value={userData.contact_number || "Not provided"}
                iconColor="text-green-600"
              />
            </div>
          </div>

          {/* Address Information Section */}
          <div className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 rounded-lg p-4 border border-green-200">
            <div className="flex items-center gap-2 mb-4">
              <MapPin className="h-5 w-5 text-green-600" />
              <h3 className="font-semibold text-foreground">
                Address Information
              </h3>
            </div>

            <InfoItem
              icon={MapPin}
              label="Complete Address"
              value={fullAddress}
              iconColor="text-green-600"
            />
          </div>

          {/* Security Notice */}
          {mode === "create" && (
            <div className="bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-amber-900/20 dark:to-yellow-900/20 rounded-lg p-4 border border-amber-200">
              <div className="flex items-center gap-2 mb-2">
                <Lock className="h-5 w-5 text-amber-600" />
                <h3 className="font-semibold text-amber-800 dark:text-amber-200">
                  Security Notice
                </h3>
              </div>
              <p className="text-sm text-amber-700 dark:text-amber-300">
                Account credentials will be created and the user will be able to
                log in to the system. Ensure all information is accurate before
                proceeding.
              </p>
            </div>
          )}

          {/* Facility Information */}
          <div className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-900/20 dark:to-violet-900/20 rounded-lg p-4 border border-purple-200">
            <div className="flex items-center gap-2 mb-2">
              <Building2 className="h-5 w-5 text-purple-600" />
              <h3 className="font-semibold text-foreground">
                Healthcare Facility
              </h3>
            </div>
            <p className="text-sm text-muted-foreground">
              This user will be registered under <strong>Baliwag RHU 1</strong>{" "}
              facility in Baliuag, Bulacan.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end gap-3 pt-6 border-t">
          <Button
            variant="outline"
            onClick={handleCancelWithToast}
            disabled={isLoading}
            className="min-w-[120px] font-medium hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-colors"
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirmWithToast}
            disabled={isLoading}
            className={cn(
              "min-w-[160px] font-medium relative overflow-hidden",
              !isLoading &&
                "hover:bg-primary/90 transition-all duration-300 ease-in-out transform hover:scale-105 focus:ring-4 focus:ring-primary/30"
            )}
          >
            {isLoading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                {mode === "create" ? "Creating User..." : "Updating User..."}
              </>
            ) : (
              <>
                <CheckCircle className="mr-2 h-4 w-4" />
                {mode === "create" ? "Create User" : "Update User"}
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
