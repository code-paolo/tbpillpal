import React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

/**
 * A wrapper component that provides tooltip context to the application
 */
export function TooltipWrapper({ children }: { children: React.ReactNode }) {
  return (
    <TooltipPrimitive.Provider delayDuration={300}>
      {children}
    </TooltipPrimitive.Provider>
  );
}
