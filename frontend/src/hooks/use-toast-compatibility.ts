import React from "react";
import {
  toast as shadcnToast,
  useToast as useShadcnToast,
} from "@/components/ui/use-toast";
import { useCustomToast } from "./use-custom-toast";
import { ToastMessageType } from "@/types/toast";
import { CustomToastContext } from "@/contexts/custom-toast-context";

// Map shadcn/ui toast variants to our custom toast types
const mapVariantToType = (
  variant?: "default" | "destructive" | undefined
): ToastMessageType => {
  switch (variant) {
    case "destructive":
      return "error";
    case "default":
    default:
      return "info";
  }
};

// Compatibility layer for toast function
export const toast = (props: {
  title: string;
  description?: string;
  variant?: "default" | "destructive";
  duration?: number;
}) => {
  // Call shadcn/ui toast
  shadcnToast(props);

  // We can't reliably access the custom toast context outside of a React component
  // The custom toast will be handled by useToastCompatibility in components
};

// Hook for use within components
export function useToastCompatibility() {
  const shadcnToastHook = useShadcnToast();
  const { addToast } = useCustomToast();

  return {
    ...shadcnToastHook,
    toast: (props: {
      title: string;
      description?: string;
      variant?: "default" | "destructive";
      duration?: number;
    }) => {
      // Call shadcn/ui toast
      shadcnToastHook.toast(props);

      // Call custom toast
      const customToastType = mapVariantToType(props.variant);
      addToast({
        type: customToastType,
        title: props.title,
        description: props.description,
        duration: props.duration,
      });
    },
  };
}
