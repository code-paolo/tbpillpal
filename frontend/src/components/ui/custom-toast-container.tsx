import React from "react";
import { ToastMessage } from "@/types/toast";
import { CustomToastItem } from "./custom-toast-item";
import { cn } from "@/lib/utils";

interface CustomToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  className?: string;
}

export function CustomToastContainer({
  toasts,
  onDismiss,
  className,
}: CustomToastContainerProps) {
  if (!toasts.length) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-relevant="additions removals"
      className={cn(
        "fixed top-4 right-4 z-[200] flex flex-col items-end space-y-2",
        className
      )}
    >
      {toasts.map((toast) => (
        <CustomToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
