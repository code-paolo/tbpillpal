import React, { useEffect, useState } from "react";
import { ToastMessage, ToastMessageType } from "@/types/toast";
import { cn } from "@/lib/utils";
import { X, CheckCircle, AlertTriangle, Info, AlertCircle } from "lucide-react";

interface CustomToastItemProps {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}

const toastIcons: Record<ToastMessageType, React.ElementType> = {
  success: CheckCircle,
  error: AlertCircle, // Using AlertCircle for a more common error icon
  warning: AlertTriangle,
  info: Info,
};

const toastBaseStyles =
  "p-4 rounded-md shadow-lg flex items-start w-full max-w-sm pointer-events-auto";
const toastTypeStyles: Record<ToastMessageType, string> = {
  success: "bg-green-50 border-green-300 text-green-700",
  error: "bg-red-50 border-red-300 text-red-700",
  warning: "bg-yellow-50 border-yellow-300 text-yellow-700",
  info: "bg-blue-50 border-blue-300 text-blue-700",
};

export function CustomToastItem({ toast, onDismiss }: CustomToastItemProps) {
  const [isVisible, setIsVisible] = useState(true);
  const Icon = toastIcons[toast.type];

  useEffect(() => {
    if (toast.duration) {
      const timer = setTimeout(() => {
        setIsVisible(false);
        // Wait for animation before removing from DOM
        setTimeout(() => onDismiss(toast.id), 300); // Assuming 300ms fade-out
      }, toast.duration);
      return () => clearTimeout(timer);
    }
  }, [toast.duration, toast.id, onDismiss]);

  const handleDismiss = () => {
    setIsVisible(false);
    setTimeout(() => onDismiss(toast.id), 300);
  };

  // Basic fade-in/out transition (can be enhanced with a library or more CSS)
  const transitionStyles = isVisible
    ? "opacity-100 translate-y-0"
    : "opacity-0 -translate-y-5";

  return (
    <div
      role="alert"
      aria-live={
        toast.type === "error" || toast.type === "warning"
          ? "assertive"
          : "polite"
      }
      aria-atomic="true"
      className={cn(
        toastBaseStyles,
        toastTypeStyles[toast.type],
        "transition-all duration-300 ease-in-out",
        transitionStyles
      )}
      style={{ borderWidth: "1px" }} // Ensure border is visible
    >
      <div className="flex-shrink-0 mr-3">
        <Icon className="h-6 w-6" />
      </div>
      <div className="flex-grow">
        <p className="font-semibold text-sm">{toast.title}</p>
        {toast.description && (
          <p className="text-xs mt-1">{toast.description}</p>
        )}
      </div>
      <div className="ml-3 flex-shrink-0">
        <button
          onClick={handleDismiss}
          className={cn(
            "p-1 rounded-md hover:bg-black/10 focus:outline-none focus:ring-2 focus:ring-offset-1",
            toast.type === "success" && "focus:ring-green-500",
            toast.type === "error" && "focus:ring-red-500",
            toast.type === "warning" && "focus:ring-yellow-500",
            toast.type === "info" && "focus:ring-blue-500"
          )}
          aria-label="Dismiss notification"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
