import React from "react";
import { Loader2 } from "lucide-react";

interface SpinnerProps {
  size?: "default" | "sm" | "lg";
}

// Simple inline Spinner component
export function Spinner({ size = "default" }: SpinnerProps) {
  const sizeClass =
    size === "sm" ? "h-4 w-4" : size === "lg" ? "h-8 w-8" : "h-6 w-6";

  return (
    <div className="flex justify-center items-center">
      <Loader2 className={`${sizeClass} animate-spin`} />
    </div>
  );
}
