import React from "react";
import { PageHeaderProps } from "../types";

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="relative mb-8">
      {/* Decorative accent line */}
      <div className="absolute left-0 top-0 h-10 w-1.5 bg-primary rounded-full shadow-sm" />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pl-4 border-b pb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary">
            {title}
          </h1>
          {description && (
            <p className="text-muted-foreground mt-1 max-w-3xl">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex items-center gap-3 mt-2 md:mt-0">{actions}</div>
        )}
      </div>
    </div>
  );
}
