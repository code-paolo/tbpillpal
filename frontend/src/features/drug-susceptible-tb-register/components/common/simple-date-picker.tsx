import React from "react";
import { Input } from "@/components/ui/input";

interface DatePickerProps {
  date: Date | undefined;
  setDate: (date: Date) => void;
}

/**
 * A simple date picker component used in TB register forms
 */
export const SimpleDatePicker: React.FC<DatePickerProps> = ({
  date,
  setDate,
}) => {
  return (
    <Input
      type="date"
      value={date ? date.toISOString().substring(0, 10) : ""}
      onChange={(e) => {
        if (e.target.value) {
          setDate(new Date(e.target.value));
        }
      }}
    />
  );
};
