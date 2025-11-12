import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { format } from "date-fns";
import {
  Timestamp,
  getDoc,
  DocumentReference,
  DocumentData,
} from "firebase/firestore";
import {
  PlusIcon,
  SearchIcon,
  RefreshCw,
  Calendar,
  Pill,
  CalendarHeart,
  AlertCircle,
  Users,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Patient } from "../../patients/hooks/use-patients";
import { Reminder } from "../services/reminder-service";

// Enhanced reminder status colors with better contrast
const statusColors: Record<string, string> = {
  Pending: "bg-yellow-500 hover:bg-yellow-600 text-yellow-900",
  "For Review": "bg-blue-500 hover:bg-blue-600 text-white",
  Completed: "bg-green-500 hover:bg-green-600 text-white",
  Invalid: "bg-gray-500 hover:bg-gray-600 text-white",
  Missed: "bg-red-500 hover:bg-red-600 text-white",
};

// Enhanced reminder types with icons
const reminderTypes = [
  { value: "All", label: "All Types", icon: <Calendar className="h-4 w-4" /> },
  {
    value: "MedicationIntake",
    label: "Medication Intake",
    icon: <Pill className="h-4 w-4" />,
  },
  {
    value: "MonthlyCheckup",
    label: "Monthly Checkup",
    icon: <CalendarHeart className="h-4 w-4" />,
  },
  {
    value: "MedicationRefill",
    label: "Medication Refill",
    icon: <RefreshCw className="h-4 w-4" />,
  },
  {
    value: "SputumReEvaluation",
    label: "Sputum Re-Evaluation",
    icon: <AlertCircle className="h-4 w-4" />,
  },
  { value: "DOTS", label: "DOTS Session", icon: <Users className="h-4 w-4" /> },
];

// Enhanced reminder statuses
const reminderStatuses = [
  { value: "All", label: "All Statuses" },
  { value: "Pending", label: "Pending" },
  { value: "For Review", label: "For Review" },
  { value: "Completed", label: "Completed" },
  { value: "Invalid", label: "Invalid" },
  { value: "Missed", label: "Missed" },
];

// Priority levelsconst priorityLevels = [  { value: "All", label: "All Priorities" },  { value: "High", label: "High Priority" },  { value: "Medium", label: "Medium Priority" },  { value: "Low", label: "Low Priority" },];// Extended Patient interface with barangayinterface ExtendedPatient extends Patient {  barangay?: string;  municipality?: string;  province?: string;  user_data?: {    first_name?: string;    last_name?: string;    middle_name?: string;    barangay?: string;    municipality?: string;    province?: string;  };}

interface ReminderListProps {
  className?: string;
  patient?:
    | Patient
    | {
        id: string;
        tb_code?: string;
        user_ref?: DocumentReference<DocumentData>;
        first_name?: string;
        last_name?: string;
      };
  reminders: Reminder[];
  isLoading?: boolean;
  onStatusChange?: (reminderId: string, newStatus: string) => Promise<void>;
  onEditReminder?: (reminderId: string) => void;
  onDeleteReminder?: (reminderId: string) => void;
  onRefresh?: () => void;
  showAddButton?: boolean;
  onViewReminder?: (reminderId: string) => void;
}

interface UserData {
  first_name?: string;
  last_name?: string;
  [key: string]: any;
}

export function ReminderList({
  className,
  patient,
  reminders,
  isLoading = false,
  onStatusChange,
  onEditReminder,
  onDeleteReminder,
  onRefresh,
  showAddButton = true,
  onViewReminder,
}: ReminderListProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [patientName, setPatientName] = useState<string>("");

  // State
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");

  // Load patient name on component mount
  useEffect(() => {
    const loadPatientName = async () => {
      if (patient) {
        // First check if patient already has first_name and last_name directly
        if ("first_name" in patient && "last_name" in patient) {
          setPatientName(`${patient.first_name} ${patient.last_name}`);
          return;
        }

        // If user_ref exists, get user data
        if (patient.user_ref && typeof patient.user_ref === "object") {
          try {
            const userDocRef =
              patient.user_ref as DocumentReference<DocumentData>;
            const userDoc = await getDoc(userDocRef);
            if (userDoc.exists()) {
              const userData = userDoc.data() as UserData;
              setPatientName(
                `${userData.first_name || ""} ${userData.last_name || ""}`
              );
            }
          } catch (error) {
            console.error("Error loading user data:", error);
            setPatientName("Unknown Patient");
          }
        }
      }
    };

    loadPatientName();
  }, [patient]);

  // Filter reminders based on current filters and search term
  const filteredReminders = React.useMemo(() => {
    if (!reminders || !reminders.length) return [];

    return reminders.filter((reminder: Reminder) => {
      if (!reminder) return false;

      // Filter by status
      if (statusFilter !== "All" && reminder.status !== statusFilter) {
        return false;
      }

      // Filter by type
      if (typeFilter !== "All" && reminder.reminder_type !== typeFilter) {
        return false;
      }

      // Filter by search term
      if (searchTerm.trim() !== "") {
        const searchLower = searchTerm.toLowerCase();
        const hasMatch =
          reminder.notes?.toLowerCase()?.includes(searchLower) ||
          reminder.reminder_type?.toLowerCase()?.includes(searchLower);

        if (!hasMatch) return false;
      }

      return true;
    });
  }, [reminders, statusFilter, typeFilter, searchTerm]);

  // Format date for display
  const formatDate = (timestamp: Timestamp) => {
    if (!timestamp) return "N/A";
    try {
      return format(timestamp.toDate(), "PPP");
    } catch (error) {
      return "Invalid date";
    }
  };

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Reminders</CardTitle>
          <CardDescription>
            {patient
              ? `Manage reminders for ${patientName}`
              : "Manage patient reminders and notifications"}
          </CardDescription>
        </div>
        {showAddButton && (
          <Button
            onClick={() =>
              patient
                ? navigate(
                    `/reminders/create?patient_id=${patient.id}&tb_code=${
                      patient.tb_code || ""
                    }`
                  )
                : navigate("/reminders/create")
            }
          >
            <PlusIcon className="mr-2 h-4 w-4" />
            Add Reminder
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {/* Filters */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          <div className="relative">
            <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
            <Input
              placeholder="Search reminders..."
              className="pl-8"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Filter by type" />
            </SelectTrigger>
            <SelectContent>
              {reminderTypes.map((type) => (
                <SelectItem key={type.value} value={type.value}>
                  {type.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                {reminderStatuses.map((status) => (
                  <SelectItem key={status.value} value={status.value}>
                    {status.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {onRefresh && (
              <Button variant="outline" size="icon" onClick={onRefresh}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Reminders Table */}
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : filteredReminders.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-500">
            {reminders.length === 0
              ? "No reminders found"
              : "No reminders match your search criteria"}
          </div>
        ) : (
          <div className="border rounded-md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredReminders.map((reminder) => (
                  <TableRow key={reminder.id}>
                    <TableCell className="font-medium">
                      {reminder.reminder_type}
                    </TableCell>
                    <TableCell>{formatDate(reminder.due_date)}</TableCell>
                    <TableCell className="max-w-[200px] truncate">
                      {reminder.notes || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={
                          statusColors[reminder.status] || "bg-gray-500"
                        }
                      >
                        {reminder.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {" "}
                        {onStatusChange &&
                          reminder.status !== "Completed" &&
                          reminder.status !== "Invalid" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                onStatusChange(reminder.id, "Completed")
                              }
                            >
                              Mark Complete
                            </Button>
                          )}
                        {onEditReminder && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onEditReminder(reminder.id)}
                          >
                            Edit
                          </Button>
                        )}
                        {onDeleteReminder && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-500 hover:text-red-700"
                            onClick={() => onDeleteReminder(reminder.id)}
                          >
                            Delete
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
