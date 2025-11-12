import React from "react";
import { cn } from "@/lib/utils";
import { Check, X, AlertCircle } from "lucide-react";
import { validatePasswordStrength } from "@/features/patient/patient-schema";

interface PasswordStrengthIndicatorProps {
  password: string;
  className?: string;
}

export const PasswordStrengthIndicator: React.FC<
  PasswordStrengthIndicatorProps
> = ({ password, className }) => {
  const getStrengthInfo = (password: string) => {
    if (!password)
      return {
        strength: 0,
        label: "Enter password",
        color: "bg-gray-300",
        isValid: false,
        message: "",
      };

    // Use the same validation function as the schema
    const validation = validatePasswordStrength(password);

    let label = "Weak";
    let color = "bg-red-500";

    if (validation.isValid) {
      if (validation.strength >= 5) {
        label = "Very Strong";
        color = "bg-green-600";
      } else if (validation.strength >= 4) {
        label = "Strong";
        color = "bg-green-500";
      } else {
        label = "Good";
        color = "bg-yellow-500";
      }
    } else {
      // Still weak if validation fails
      if (validation.strength >= 3) {
        label = "Fair";
        color = "bg-orange-500";
      }
    }

    return {
      strength: validation.strength,
      label,
      color,
      isValid: validation.isValid,
      message: validation.message,
    };
  };

  const requirements = [
    { label: "At least 8 characters", met: password.length >= 8 },
    { label: "One uppercase letter", met: /[A-Z]/.test(password) },
    { label: "One lowercase letter", met: /[a-z]/.test(password) },
    { label: "One number", met: /\d/.test(password) },
    {
      label: "One special character",
      met: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password),
    },
  ];

  const { strength, label, color, isValid, message } =
    getStrengthInfo(password);

  return (
    <div className={cn("space-y-3 min-h-[120px]", className)}>
      {/* Simplified Strength Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Password Strength</span>
          <span
            className={cn(
              "font-medium",
              isValid ? "text-green-600" : "text-orange-600"
            )}
          >
            {label}
          </span>
        </div>
        <div className="flex space-x-1">
          {[1, 2, 3, 4, 5].map((level) => (
            <div
              key={level}
              className={cn(
                "h-2 flex-1 rounded-sm transition-colors duration-200",
                level <= strength ? color : "bg-muted"
              )}
            />
          ))}
        </div>
      </div>

      {/* Requirements Checklist */}
      <div className="space-y-1">
        <div className="grid grid-cols-1 gap-1">
          {requirements.map((req, index) => (
            <div key={index} className="flex items-center gap-2 text-xs">
              {req.met ? (
                <Check className="h-3 w-3 text-green-500 flex-shrink-0" />
              ) : (
                <X className="h-3 w-3 text-muted-foreground flex-shrink-0" />
              )}
              <span
                className={cn(
                  "transition-colors",
                  req.met ? "text-green-600" : "text-muted-foreground"
                )}
              >
                {req.label}
              </span>
            </div>
          ))}
        </div>

        {/* Additional requirement for 3+ criteria */}
        <div className="flex items-center gap-2 text-xs pt-1 border-t border-muted">
          {isValid ? (
            <Check className="h-3 w-3 text-green-500 flex-shrink-0" />
          ) : (
            <X className="h-3 w-3 text-muted-foreground flex-shrink-0" />
          )}
          <span
            className={cn(
              "transition-colors font-medium",
              isValid ? "text-green-600" : "text-muted-foreground"
            )}
          >
            At least 3 of the above requirements
          </span>
        </div>
      </div>

      {/* Error Message */}
      {!isValid && message && password && (
        <div className="flex items-start gap-2 p-2 bg-orange-50 border border-orange-200 rounded-md">
          <AlertCircle className="h-4 w-4 text-orange-500 mt-0.5 flex-shrink-0" />
          <p className="text-xs text-orange-700">{message}</p>
        </div>
      )}
    </div>
  );
};
