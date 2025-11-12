import { useContext } from "react";
import { CustomToastContext } from "@/contexts/custom-toast-context"; // Adjust path as needed

export function useCustomToast() {
  const context = useContext(CustomToastContext);
  if (context === undefined) {
    throw new Error("useCustomToast must be used within a CustomToastProvider");
  }
  return context;
}
