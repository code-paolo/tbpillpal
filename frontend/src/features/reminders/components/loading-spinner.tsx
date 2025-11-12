import React from "react";
import { Loader2 } from "lucide-react";
import { useLoadingStore } from "../stores/loading-store";

interface LoadingSpinnerProps {
  size?: "xs" | "sm" | "md" | "lg";
  operation?: string; // Optional specific operation to check
  className?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = "md",
  operation,
  className = "",
}) => {
  // Use the Zustand loading store to determine if we should show loading state
  const { operations, isLoading, intensiveOperation } = useLoadingStore();

  // Determine if we should show the spinner based on:
  // 1. Global loading state if no operation specified
  // 2. Specific operation loading state if provided
  // 3. Intensive operation in progress
  const shouldShow = operation
    ? Object.values(operations).some(
        (op) => op.operation === operation && op.isActive
      )
    : isLoading || intensiveOperation.isActive;

  if (!shouldShow) return null;

  // Size classes for the spinner
  const sizeClasses = {
    xs: "h-3 w-3",
    sm: "h-4 w-4",
    md: "h-5 w-5",
    lg: "h-8 w-8",
  };

  const spinnerSize = sizeClasses[size] || sizeClasses.md;

  return (
    <Loader2
      className={`animate-spin text-primary ${spinnerSize} ${className}`}
      aria-label="Loading"
    />
  );
};

// Also export a loading button component for easy use
interface LoadingButtonSpinnerProps {
  loading?: boolean;
  size?: "xs" | "sm" | "md";
  className?: string;
}

export const LoadingButtonSpinner: React.FC<LoadingButtonSpinnerProps> = ({
  loading = false,
  size = "sm",
  className = "",
}) => {
  if (!loading) return null;

  const sizeClasses = {
    xs: "h-3 w-3",
    sm: "h-4 w-4",
    md: "h-5 w-5",
  };

  const spinnerSize = sizeClasses[size] || sizeClasses.sm;

  return (
    <Loader2
      className={`animate-spin ${spinnerSize} ${className}`}
      aria-label="Loading"
    />
  );
};
