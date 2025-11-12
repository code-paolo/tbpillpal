import React from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import {
  Calendar,
  Scale,
  Thermometer,
  Clipboard,
  Pill,
  AlertCircle,
  HeartPulse,
  FileCheck, // Instead of Lungs
  CalendarRange,
  FileText,
  FileImage, // Instead of FileMedical
} from "lucide-react";

export interface CheckupHistoryViewProps {
  checkup: any; // Should match the structure from monthly_checkup
  onClose?: () => void;
}

export const CheckupHistoryView: React.FC<CheckupHistoryViewProps> = ({
  checkup,
  onClose,
}) => {
  if (!checkup) return null;

  // Format dates safely
  const formatDate = (dateValue: any, formatStr = "PPP") => {
    if (!dateValue) return "Not specified";
    try {
      if (typeof dateValue === "string") {
        return format(new Date(dateValue), formatStr);
      } else if (dateValue.toDate) {
        return format(dateValue.toDate(), formatStr);
      } else {
        return format(dateValue, formatStr);
      }
    } catch (e) {
      return "Invalid date";
    }
  };

  // Helper to display a field label and value with icon
  const Field = ({
    icon,
    label,
    value,
    className = "",
  }: {
    icon: React.ReactNode;
    label: string;
    value: any;
    className?: string;
  }) => {
    const displayValue =
      value === undefined || value === null || value === "" ? (
        <em className="text-gray-400">None</em>
      ) : (
        String(value)
      );

    return (
      <div className={`flex items-start mb-4 ${className}`}>
        <div className="shrink-0 mr-3 mt-1">{icon}</div>
        <div className="flex-1">
          <h4 className="font-semibold text-sm mb-1 text-gray-700">{label}</h4>
          <p className="text-sm break-words">{displayValue}</p>
        </div>
      </div>
    );
  };

  // Section component to group related fields
  const Section = ({
    title,
    children,
  }: {
    title: string;
    children: React.ReactNode;
  }) => (
    <div className="mb-6">
      <h3 className="text-md font-bold mb-3 text-gray-800 border-l-4  pl-2">
        {title}
      </h3>
      <div className="ml-1">{children}</div>
    </div>
  );

  // Format month as ordinal
  const formatMonth = (month: number) => {
    if (!month && month !== 0) return "";
    const suffix = ["th", "st", "nd", "rd"];
    const v = month % 100;
    return month + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
  };

  // Boolean indicator with colored badge
  const BooleanIndicator = ({
    value,
    label,
  }: {
    value: boolean;
    label: string;
  }) => (
    <Badge variant={value ? "destructive" : "outline"} className="mr-2 mb-2">
      {label}: {value ? "Yes" : "No"}
    </Badge>
  );

  return (
    <Card className="w-full ">
      <CardHeader className="pb-4">
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="text-xl font-bold text-primary">
              Monthly Checkup Record
              {checkup.checkup_month ? (
                <Badge variant="secondary" className="ml-2 text-sm">
                  Month {formatMonth(checkup.checkup_month)}
                </Badge>
              ) : null}
            </CardTitle>
            <CardDescription className="flex items-center mt-1">
              <Calendar className="h-4 w-4 mr-2" />
              {formatDate(checkup.checkup_date)}
            </CardDescription>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold">{checkup.tb_code}</div>
            <div className="flex flex-col items-end mt-1 space-y-1 text-xs text-gray-600">
              <div className="flex items-center">
                <Scale className="h-4 w-4 mr-1" />
                <span>{checkup.weight || 0} kg</span>
              </div>

              {checkup.temperature ? (
                <div className="flex items-center">
                  <Thermometer className="h-4 w-4 mr-1" />
                  <span>{checkup.temperature}°C</span>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-6 py-5 grid gap-6 md:grid-cols-2">
        <div>
          <Section title="Vital Signs">
            {checkup.blood_pressure && (
              <Field
                icon={<HeartPulse className="h-5 w-5 text-red-500" />}
                label="Blood Pressure"
                value={checkup.blood_pressure}
              />
            )}
            {checkup.temperature && (
              <Field
                icon={<Thermometer className="h-5 w-5 text-orange-500" />}
                label="Temperature"
                value={`${checkup.temperature}°C`}
              />
            )}
          </Section>

          <Section title="Symptoms">
            <div className="flex flex-wrap mb-3">
              <BooleanIndicator
                value={Boolean(checkup.has_cough)}
                label="Cough"
              />
              <BooleanIndicator
                value={Boolean(checkup.has_fever)}
                label="Fever"
              />
              <BooleanIndicator
                value={Boolean(checkup.has_night_sweats)}
                label="Night Sweats"
              />
            </div>
            <Field
              icon={<Clipboard className="h-5 w-5 text-indigo-500" />}
              label="Notes"
              value={checkup.notes}
            />
          </Section>

          <Section title="Laboratory Tests">
            {checkup.sputum_test_result && (
              <Field
                icon={<FileCheck className="h-5 w-5 text-blue-500" />}
                label="Sputum Test"
                value={checkup.sputum_test_result}
              />
            )}
            {(checkup.xray_done || checkup.xray_result) && (
              <Field
                icon={<FileImage className="h-5 w-5 text-purple-500" />}
                label="X-Ray Results"
                value={
                  checkup.xray_result ||
                  (checkup.xray_done ? "Completed" : "Not done")
                }
              />
            )}
          </Section>

          <Section title="Medication">
            <Field
              icon={<Pill className="h-5 w-5 text-green-500" />}
              label="Adherence Check"
              value={checkup.adherence_check || "Not assessed"}
            />
            <Field
              icon={<AlertCircle className="h-5 w-5 text-orange-500" />}
              label="Side Effects"
              value={checkup.side_effects || "None reported"}
            />
          </Section>
        </div>

        <div>
          <Section title="Physical Measurements">
            <Field
              icon={<Scale className="h-5 w-5 text-blue-500" />}
              label="Weight"
              value={`${checkup.weight || 0} kg`}
            />
          </Section>

          <Section title="Follow-up">
            {checkup.next_appointment ? (
              <Field
                icon={<CalendarRange className="h-5 w-5 text-green-500" />}
                label="Next Appointment"
                value={formatDate(checkup.next_appointment)}
              />
            ) : null}
            <Field
              icon={<FileText className="h-5 w-5 text-blue-500" />}
              label="Treatment Month"
              value={
                checkup.checkup_month
                  ? `Month ${checkup.checkup_month}`
                  : "Not specified"
              }
            />
          </Section>

          <Section title="Additional Information">
            <Field
              icon={<FileText className="h-5 w-5 text-gray-500" />}
              label="Notes"
              value={checkup.notes}
            />

            <div className="text-xs text-gray-500 mt-4 pt-2 border-t">
              <div>
                Record created on {formatDate(checkup.created_at, "PPP p")}
              </div>
              {checkup.updated_at &&
                checkup.updated_at !== checkup.created_at && (
                  <div className="mt-1">
                    Last updated on {formatDate(checkup.updated_at, "PPP p")}
                  </div>
                )}
            </div>
          </Section>
        </div>
      </CardContent>

      {onClose && (
        <CardFooter className="border-t bg-gray-50 px-6 py-3 flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </CardFooter>
      )}
    </Card>
  );
};
