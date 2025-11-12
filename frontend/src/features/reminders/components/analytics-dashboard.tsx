import React, { useMemo } from "react";
import {
  format,
  subMonths,
  isWithinInterval,
  startOfMonth,
  endOfMonth,
} from "date-fns";
import {
  Pill,
  Calendar,
  TestTube,
  Package,
  BarChart,
  PieChart,
  TrendingUp,
  CheckCircle,
  XCircle,
  Clock,
  CalendarCheck,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ExtendedReminder } from "../types";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

// Helper function to format reminder type
const formatReminderType = (type: string | undefined): string => {
  if (!type) return "Unknown";
  return type
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (str) => str.toUpperCase())
    .trim();
};

// Helper function to check if reminder is a monthly checkup
const isMonthlyCheckup = (reminder: ExtendedReminder): boolean => {
  return (
    reminder.reminder_type === "MonthlyCheckup" ||
    reminder.reminder_type?.toLowerCase().includes("monthlycheckup") ||
    reminder.reminder_type?.toLowerCase().includes("monthly checkup")
  );
};

// Helper to get appropriate color for status
const getStatusColor = (status: string): string => {
  switch (status?.toLowerCase()) {
    case "completed":
      return "bg-green-100 text-green-800 border-green-200";
    case "missed":
      return "bg-red-100 text-red-800 border-red-200";
    case "pending":
      return "bg-yellow-100 text-yellow-800 border-yellow-200";
    case "for review":
      return "bg-blue-100 text-blue-800 border-blue-200";
    default:
      return "bg-gray-100 text-gray-800 border-gray-200";
  }
};

// Get icon for reminder type
const getReminderTypeIcon = (type: string | undefined) => {
  switch (type?.toLowerCase()) {
    case "medication":
    case "medicationintake":
      return <Pill className="h-4 w-4" />;
    case "monthlycheckup":
      return <CalendarCheck className="h-4 w-4" />;
    case "refill":
      return <Package className="h-4 w-4" />;
    case "lab":
      return <TestTube className="h-4 w-4" />;
    default:
      return <Calendar className="h-4 w-4" />;
  }
};

// Sample function to calculate completion rate
const calculateCompletionRate = (
  reminders: ExtendedReminder[],
  type?: string
): number => {
  const filteredReminders = type
    ? reminders.filter((r) =>
        r.reminder_type?.toLowerCase().includes(type.toLowerCase())
      )
    : reminders;

  if (filteredReminders.length === 0) return 0;

  const completed = filteredReminders.filter(
    (r) => r.status?.toLowerCase() === "completed"
  ).length;

  return (completed / filteredReminders.length) * 100;
};

// Define the AnalyticsDashboard component
export const AnalyticsDashboard = ({
  reminders = [],
}: {
  reminders: ExtendedReminder[];
}) => {
  // Calculate statistics for all reminders
  const stats = useMemo(() => {
    // Filter reminders by type
    const medicationReminders = reminders.filter((r) =>
      r.reminder_type?.toLowerCase().includes("medication")
    );
    const monthlyCheckupReminders = reminders.filter(isMonthlyCheckup);
    const labReminders = reminders.filter((r) =>
      r.reminder_type?.toLowerCase().includes("lab")
    );

    // Count by status
    const countByStatus = reminders.reduce((acc, reminder) => {
      const status = reminder.status?.toLowerCase() || "unknown";
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Calculate monthly trends (last 6 months)
    const monthlyData = Array.from({ length: 6 }, (_, i) => {
      const month = subMonths(new Date(), i);
      const start = startOfMonth(month);
      const end = endOfMonth(month);

      const monthlyReminders = reminders.filter((r) => {
        const date = r.due_date ? new Date(r.due_date as any) : null;
        return date && isWithinInterval(date, { start, end });
      });

      return {
        month: format(month, "MMM yyyy"),
        total: monthlyReminders.length,
        completed: monthlyReminders.filter(
          (r) => r.status?.toLowerCase() === "completed"
        ).length,
        missed: monthlyReminders.filter(
          (r) => r.status?.toLowerCase() === "missed"
        ).length,
        monthly_checkups: monthlyReminders.filter(isMonthlyCheckup).length,
        monthly_checkups_completed: monthlyReminders.filter(
          (r) => isMonthlyCheckup(r) && r.status?.toLowerCase() === "completed"
        ).length,
      };
    }).reverse();

    // Monthly checkup completion stats by patient
    const patientCheckupStats = monthlyCheckupReminders.reduce(
      (acc, reminder) => {
        const patientName =
          reminder.patient_name || reminder.tb_code || "Unknown Patient";

        if (!acc[patientName]) {
          acc[patientName] = {
            total: 0,
            completed: 0,
            missed: 0,
            pending: 0,
          };
        }

        acc[patientName].total++;

        if (reminder.status?.toLowerCase() === "completed") {
          acc[patientName].completed++;
        } else if (reminder.status?.toLowerCase() === "missed") {
          acc[patientName].missed++;
        } else {
          acc[patientName].pending++;
        }

        return acc;
      },
      {} as Record<
        string,
        { total: number; completed: number; missed: number; pending: number }
      >
    );

    return {
      total: reminders.length,
      completed: reminders.filter(
        (r) => r.status?.toLowerCase() === "completed"
      ).length,
      missed: reminders.filter((r) => r.status?.toLowerCase() === "missed")
        .length,
      pending: reminders.filter((r) => r.status?.toLowerCase() === "pending")
        .length,
      medication: {
        total: medicationReminders.length,
        completed: medicationReminders.filter(
          (r) => r.status?.toLowerCase() === "completed"
        ).length,
        rate: calculateCompletionRate(medicationReminders),
      },
      monthly_checkup: {
        total: monthlyCheckupReminders.length,
        completed: monthlyCheckupReminders.filter(
          (r) => r.status?.toLowerCase() === "completed"
        ).length,
        rate: calculateCompletionRate(monthlyCheckupReminders),
        byPatient: patientCheckupStats,
      },
      lab: {
        total: labReminders.length,
        completed: labReminders.filter(
          (r) => r.status?.toLowerCase() === "completed"
        ).length,
        rate: calculateCompletionRate(labReminders),
      },
      countByStatus,
      monthlyTrends: monthlyData,
    };
  }, [reminders]);

  // Extract unique reminder types
  const reminderTypes = useMemo(() => {
    const types = new Set<string>();
    reminders.forEach((r) => {
      if (r.reminder_type) {
        types.add(formatReminderType(r.reminder_type));
      }
    });
    return Array.from(types);
  }, [reminders]);

  // Extract unique patients
  const patients = useMemo(() => {
    const patientSet = new Set<string>();
    reminders.forEach((r) => {
      if (r.patient_name) {
        patientSet.add(r.patient_name);
      } else if (r.tb_code) {
        patientSet.add(r.tb_code);
      }
    });
    return Array.from(patientSet);
  }, [reminders]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Overview cards */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Reminders
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
            <div className="text-xs text-muted-foreground mt-1">
              {stats.completed} completed, {stats.missed} missed,{" "}
              {stats.pending} pending
            </div>
            <Progress
              value={(stats.completed / stats.total) * 100}
              className="h-1.5 mt-3"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Medication Adherence
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round(stats.medication.rate)}%
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {stats.medication.completed} of {stats.medication.total} reminders
              completed
            </div>
            <Progress value={stats.medication.rate} className="h-1.5 mt-3" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Monthly Checkups
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round(stats.monthly_checkup.rate)}%
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {stats.monthly_checkup.completed} of {stats.monthly_checkup.total}{" "}
              checkups completed
            </div>
            <Progress
              value={stats.monthly_checkup.rate}
              className="h-1.5 mt-3"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Lab Tests
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round(stats.lab.rate)}%
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {stats.lab.completed} of {stats.lab.total} lab tests completed
            </div>
            <Progress value={stats.lab.rate} className="h-1.5 mt-3" />
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="mb-4 w-full flex">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="medications">Medication</TabsTrigger>
          <TabsTrigger value="monthly-checkups">Monthly Checkups</TabsTrigger>
          <TabsTrigger value="labs">Lab Tests</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Monthly Trends */}
            <Card className="col-span-1 md:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <TrendingUp className="h-5 w-5 mr-2 text-primary" />
                  Monthly Trends
                </CardTitle>
                <CardDescription>
                  Reminder completion trends over the past 6 months
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] w-full">
                  {stats.monthlyTrends.length > 0 ? (
                    <div className="space-y-4">
                      {stats.monthlyTrends.map((month) => (
                        <div key={month.month} className="space-y-2">
                          <div className="flex justify-between items-center">
                            <div className="font-medium">{month.month}</div>
                            <div className="text-sm text-muted-foreground">
                              {month.completed} / {month.total} completed
                            </div>
                          </div>
                          <div className="flex gap-2 items-center">
                            <Progress
                              value={
                                (month.completed / (month.total || 1)) * 100
                              }
                              className="h-2 flex-1"
                            />
                            <div className="text-xs w-10 text-right">
                              {Math.round(
                                (month.completed / (month.total || 1)) * 100
                              )}
                              %
                            </div>
                          </div>
                          <div className="flex justify-start gap-3 mt-1">
                            <Badge className="bg-blue-100 text-blue-800 border-blue-200">
                              <CalendarCheck className="h-3 w-3 mr-1" />
                              {month.monthly_checkups_completed} /{" "}
                              {month.monthly_checkups} checkups
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-full">
                      <p className="text-muted-foreground">No data available</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Reminder Types Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <PieChart className="h-5 w-5 mr-2 text-primary" />
                  Reminder Types
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {reminderTypes.map((type) => {
                    const filteredReminders = reminders.filter(
                      (r) => formatReminderType(r.reminder_type) === type
                    );
                    const completed = filteredReminders.filter(
                      (r) => r.status?.toLowerCase() === "completed"
                    ).length;
                    const completionRate =
                      (completed / filteredReminders.length) * 100;

                    return (
                      <div key={type} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center">
                            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center mr-3">
                              {getReminderTypeIcon(type)}
                            </div>
                            <span className="font-medium">{type}</span>
                          </div>
                          <div className="text-sm">
                            {completed} / {filteredReminders.length}
                          </div>
                        </div>
                        <Progress value={completionRate} className="h-2" />
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Status Distribution */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <BarChart className="h-5 w-5 mr-2 text-primary" />
                  Status Distribution
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {Object.entries(stats.countByStatus).map(
                    ([status, count]) => (
                      <div key={status} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center">
                            {status === "completed" ? (
                              <CheckCircle className="h-4 w-4 mr-2 text-green-600" />
                            ) : status === "missed" ? (
                              <XCircle className="h-4 w-4 mr-2 text-red-600" />
                            ) : (
                              <Clock className="h-4 w-4 mr-2 text-yellow-600" />
                            )}
                            <span className="capitalize font-medium">
                              {status}
                            </span>
                          </div>
                          <div className="text-sm">
                            {count} ({Math.round((count / stats.total) * 100)}%)
                          </div>
                        </div>
                        <Progress
                          value={(count / stats.total) * 100}
                          className={`h-2 ${
                            status === "completed"
                              ? "bg-green-100"
                              : status === "missed"
                              ? "bg-red-100"
                              : "bg-yellow-100"
                          }`}
                        />
                      </div>
                    )
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="monthly-checkups">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Monthly Checkup Summary */}
            <Card className="md:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <CalendarCheck className="h-5 w-5 mr-2 text-primary" />
                  Monthly Checkup Analytics
                </CardTitle>
                <CardDescription>
                  Detailed analytics for patient monthly checkups
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-4 mb-6">
                  <div className="flex flex-col items-center p-4 bg-green-50 rounded-lg">
                    <span className="text-green-800 font-medium mb-1">
                      Completed
                    </span>
                    <span className="text-2xl font-bold text-green-700">
                      {stats.monthly_checkup.completed}
                    </span>
                  </div>
                  <div className="flex flex-col items-center p-4 bg-red-50 rounded-lg">
                    <span className="text-red-800 font-medium mb-1">
                      Missed
                    </span>
                    <span className="text-2xl font-bold text-red-700">
                      {stats.monthly_checkup.total -
                        stats.monthly_checkup.completed}
                    </span>
                  </div>
                  <div className="flex flex-col items-center p-4 bg-blue-50 rounded-lg">
                    <span className="text-blue-800 font-medium mb-1">
                      Completion Rate
                    </span>
                    <span className="text-2xl font-bold text-blue-700">
                      {Math.round(stats.monthly_checkup.rate)}%
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Patient-specific Monthly Checkup Stats */}
            <Card className="md:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <User className="h-5 w-5 mr-2 text-primary" />
                  Monthly Checkups by Patient
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-5">
                  {Object.entries(stats.monthly_checkup.byPatient).map(
                    ([patient, data]) => (
                      <div key={patient} className="space-y-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center">
                            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center mr-3 text-primary">
                              <User className="h-4 w-4" />
                            </div>
                            <span className="font-medium">{patient}</span>
                          </div>
                          <div className="flex gap-2">
                            <Badge className="bg-green-100 text-green-800 border-green-200">
                              <CheckCircle className="h-3 w-3 mr-1" />
                              {data.completed}
                            </Badge>
                            <Badge className="bg-red-100 text-red-800 border-red-200">
                              <XCircle className="h-3 w-3 mr-1" />
                              {data.missed}
                            </Badge>
                            <Badge className="bg-yellow-100 text-yellow-800 border-yellow-200">
                              <Clock className="h-3 w-3 mr-1" />
                              {data.pending}
                            </Badge>
                          </div>
                        </div>
                        <Progress
                          value={(data.completed / data.total) * 100}
                          className="h-2"
                        />
                        <div className="text-xs text-muted-foreground text-right">
                          Completion rate:{" "}
                          {Math.round((data.completed / data.total) * 100)}%
                        </div>
                      </div>
                    )
                  )}

                  {Object.keys(stats.monthly_checkup.byPatient).length ===
                    0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      No monthly checkup data available for patients
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Monthly Checkup History */}
            <Card className="md:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Calendar className="h-5 w-5 mr-2 text-primary" />
                  Recent Monthly Checkups
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {reminders
                    .filter(isMonthlyCheckup)
                    .sort((a, b) => {
                      const dateA = a.due_date
                        ? new Date(a.due_date as any).getTime()
                        : 0;
                      const dateB = b.due_date
                        ? new Date(b.due_date as any).getTime()
                        : 0;
                      return dateB - dateA;
                    })
                    .slice(0, 5)
                    .map((checkup) => (
                      <div
                        key={checkup.id}
                        className="flex justify-between items-center p-3 border rounded-md"
                      >
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {checkup.patient_name ||
                              checkup.tb_code ||
                              "Unknown Patient"}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {checkup.due_date
                              ? format(new Date(checkup.due_date as any), "PPP")
                              : "No date"}
                          </span>
                        </div>
                        <Badge
                          className={getStatusColor(
                            checkup.status || "pending"
                          )}
                        >
                          {checkup.status || "Pending"}
                        </Badge>
                      </div>
                    ))}

                  {reminders.filter(isMonthlyCheckup).length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      No monthly checkup data available
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="medications">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Medication adherence summary */}
            <Card className="md:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Pill className="h-5 w-5 mr-2 text-primary" />
                  Medication Adherence Analytics
                </CardTitle>
                <CardDescription>
                  Detailed analytics for medication intake reminders
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-4 mb-6">
                  <div className="flex flex-col items-center p-4 bg-green-50 rounded-lg">
                    <span className="text-green-800 font-medium mb-1">
                      Taken
                    </span>
                    <span className="text-2xl font-bold text-green-700">
                      {stats.medication.completed}
                    </span>
                  </div>
                  <div className="flex flex-col items-center p-4 bg-red-50 rounded-lg">
                    <span className="text-red-800 font-medium mb-1">
                      Missed
                    </span>
                    <span className="text-2xl font-bold text-red-700">
                      {stats.medication.total - stats.medication.completed}
                    </span>
                  </div>
                  <div className="flex flex-col items-center p-4 bg-blue-50 rounded-lg">
                    <span className="text-blue-800 font-medium mb-1">
                      Adherence Rate
                    </span>
                    <span className="text-2xl font-bold text-blue-700">
                      {Math.round(stats.medication.rate)}%
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="labs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Lab tests summary */}
            <Card className="md:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <TestTube className="h-5 w-5 mr-2 text-primary" />
                  Lab Tests Analytics
                </CardTitle>
                <CardDescription>
                  Detailed analytics for lab test reminders
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-4 mb-6">
                  <div className="flex flex-col items-center p-4 bg-green-50 rounded-lg">
                    <span className="text-green-800 font-medium mb-1">
                      Completed
                    </span>
                    <span className="text-2xl font-bold text-green-700">
                      {stats.lab.completed}
                    </span>
                  </div>
                  <div className="flex flex-col items-center p-4 bg-red-50 rounded-lg">
                    <span className="text-red-800 font-medium mb-1">
                      Missed
                    </span>
                    <span className="text-2xl font-bold text-red-700">
                      {stats.lab.total - stats.lab.completed}
                    </span>
                  </div>
                  <div className="flex flex-col items-center p-4 bg-blue-50 rounded-lg">
                    <span className="text-blue-800 font-medium mb-1">
                      Completion Rate
                    </span>
                    <span className="text-2xl font-bold text-blue-700">
                      {Math.round(stats.lab.rate)}%
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};
