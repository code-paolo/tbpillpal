import React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "./button";
import { Alert, AlertDescription, AlertTitle } from "./alert";
import { useNavigate } from "react-router-dom";

interface AccessDeniedProps {
  message?: string;
  showBackButton?: boolean;
  backButtonText?: string;
  backTo?: string;
}

export const AccessDenied: React.FC<AccessDeniedProps> = ({
  message = "You don't have permission to access this resource.",
  showBackButton = true,
  backButtonText = "Go Back",
  backTo = "/dashboard",
}) => {
  const navigate = useNavigate();

  const handleBack = () => {
    if (backTo) {
      navigate(backTo);
    } else {
      navigate(-1);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] p-8">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto w-16 h-16 mb-6 flex items-center justify-center rounded-full bg-red-100">
          <AlertTriangle className="h-8 w-8 text-red-600" />
        </div>
        <Alert variant="destructive" className="mb-6">
          <AlertTitle className="text-lg font-semibold mb-2">
            Access Denied
          </AlertTitle>
          <AlertDescription className="text-sm">{message}</AlertDescription>
        </Alert>
        {showBackButton && (
          <Button onClick={handleBack}>{backButtonText}</Button>
        )}
      </div>
    </div>
  );
};
