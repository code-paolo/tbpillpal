import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, Calculator } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PresumptiveTbMasterlistEntry } from "../../services/presumptive-tb-masterlist-service";

// Define the screening activity data structure
interface ScreeningActivityData {
  id: string;
  date: string;
  modeOfScreening: "A" | "I" | "";
  numberScreenedByCXR: number;
  numberOfPresumptiveTBIdentified: number;
  remarks: string;
}

interface ScreeningActivitiesSectionProps {
  initialData: Partial<PresumptiveTbMasterlistEntry>;
  updateData: (data: Partial<PresumptiveTbMasterlistEntry>) => void;
}

export function ScreeningActivitiesSection({
  initialData,
  updateData,
}: ScreeningActivitiesSectionProps) {
  // Initialize with 3 empty activities
  const [activities, setActivities] = useState<ScreeningActivityData[]>(
    Array(3)
      .fill(null)
      .map((_, index) => ({
        id: `activity-${index + 1}`,
        date: "",
        modeOfScreening: "",
        numberScreenedByCXR: 0,
        numberOfPresumptiveTBIdentified: 0,
        remarks: "",
      }))
  );

  // State for summary statistics
  const [totalScreened, setTotalScreened] = useState(0);
  const [totalIdentified, setTotalIdentified] = useState(0);
  const [percentageIdentified, setPercentageIdentified] = useState(0);

  // Calculate summary statistics when activities change
  useEffect(() => {
    const newTotalScreened = activities.reduce(
      (sum, activity) => sum + (activity.numberScreenedByCXR || 0),
      0
    );
    const newTotalIdentified = activities.reduce(
      (sum, activity) => sum + (activity.numberOfPresumptiveTBIdentified || 0),
      0
    );

    setTotalScreened(newTotalScreened);
    setTotalIdentified(newTotalIdentified);

    if (newTotalScreened > 0) {
      setPercentageIdentified(
        parseFloat(((newTotalIdentified / newTotalScreened) * 100).toFixed(2))
      );
    } else {
      setPercentageIdentified(0);
    }
  }, [activities]);

  // Function to add a new activity record
  const handleAddActivity = () => {
    setActivities([
      ...activities,
      {
        id: `activity-${activities.length + 1}`,
        date: "",
        modeOfScreening: "",
        numberScreenedByCXR: 0,
        numberOfPresumptiveTBIdentified: 0,
        remarks: "",
      },
    ]);
  };

  // Function to remove an activity
  const handleRemoveActivity = (id: string) => {
    setActivities(activities.filter((activity) => activity.id !== id));
  };

  // Function to update activity data
  const handleActivityChange = (
    id: string,
    field: keyof ScreeningActivityData,
    value: any
  ) => {
    setActivities(
      activities.map((activity) =>
        activity.id === id ? { ...activity, [field]: value } : activity
      )
    );
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Summary of Screening Activities</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Category</TableHead>
                <TableHead>Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Total Persons Screened</TableCell>
                <TableCell>{totalScreened}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Presumptive TB Cases</TableCell>
                <TableCell>{totalIdentified}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Confirmed TB Cases</TableCell>
                <TableCell>
                  {initialData.final_diagnosis === "TB Confirmed" ? "1" : "0"}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Referred for Treatment</TableCell>
                <TableCell>
                  {initialData.referred_for_treatment ? "1" : "0"}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>

          <div className="mt-8">
            <h3 className="text-lg font-medium mb-4">Screening Comments</h3>
            <p className="text-gray-600">
              {initialData.patient_name && (
                <>
                  Patient {initialData.patient_name} was screened on{" "}
                  {initialData.screening_date instanceof Date
                    ? initialData.screening_date.toLocaleDateString()
                    : "today"}
                  .
                </>
              )}

              {initialData.symptoms?.cough && (
                <>
                  {" "}
                  Patient presented with cough
                  {initialData.symptoms.cough_duration_weeks && (
                    <> for {initialData.symptoms.cough_duration_weeks} weeks</>
                  )}
                  .
                </>
              )}

              {initialData.genexpert_done && (
                <>
                  {" "}
                  GeneXpert was performed
                  {initialData.genexpert_result && (
                    <> with result: {initialData.genexpert_result}</>
                  )}
                  .
                </>
              )}

              {initialData.final_diagnosis && (
                <> Final diagnosis: {initialData.final_diagnosis}.</>
              )}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Calculator className="mr-2 h-5 w-5" />
            Summary Statistics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-muted/30 p-4 rounded-lg space-y-1">
              <p className="text-sm text-muted-foreground">
                Total Screened by CXR
              </p>
              <p className="text-2xl font-bold">{totalScreened}</p>
            </div>
            <div className="bg-muted/30 p-4 rounded-lg space-y-1">
              <p className="text-sm text-muted-foreground">
                Total Presumptive TB Identified
              </p>
              <p className="text-2xl font-bold">{totalIdentified}</p>
            </div>
            <div className="bg-muted/30 p-4 rounded-lg space-y-1">
              <p className="text-sm text-muted-foreground">
                % of Presumptive TB
              </p>
              <p className="text-2xl font-bold">{percentageIdentified}%</p>
            </div>
          </div>
        </CardContent>
        <CardFooter className="border-t px-6 py-4">
          <p className="text-sm text-muted-foreground">
            These statistics are calculated automatically from the recorded
            screening activities.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
