import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/components/ui/use-toast";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Bell,
  CheckCircle2,
  AlertCircle,
  Clock,
  Eye,
  Check,
  Pill,
  Calendar,
  Info,
  User,
  AlertTriangle,
  BarChart2,
  FileText,
} from "lucide-react";
import { Notification } from "../notifications-schema";
import { notificationService } from "../notification-service";
import {
  getNotificationTypeLabel,
  getSafeNotificationType,
  NOTIFICATION_STATUS,
  NOTIFICATION_TYPES,
} from "../notification-constants";
import { cn } from "@/lib/utils";

type PatientData = {
  id: string;
  first_name: string;
  last_name: string;
  tb_code: string;
};

interface NotificationListProps {
  notifications: Notification[];
  loading: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onMarkAsRead: (notificationId: string) => Promise<void>;
  onMarkAsResolved: (notificationId: string) => Promise<void>;
  patientDataMap: Record<string, PatientData>;
}

export function NotificationList({
  notifications,
  loading,
  hasMore,
  loadingMore,
  onLoadMore,
  onMarkAsRead,
  onMarkAsResolved,
  patientDataMap,
}: NotificationListProps) {
  const navigate = useNavigate();
  const { toast } = useToast();

  // Function to get the patient information from a notification
  const getPatientInfo = (notification: Notification) => {
    const patientIdFromRef = notification.patient_ref
      ? typeof notification.patient_ref === "object" &&
        "id" in notification.patient_ref
        ? notification.patient_ref.id
        : ""
      : "";

    if (!patientIdFromRef || !patientDataMap[patientIdFromRef]) {
      const fallbackTbCode = notification.tb_code || "Unknown";
      return {
        name: "Unknown",
        tbCode: fallbackTbCode,
        actualPatientDocId: null,
      };
    }

    const patientData = patientDataMap[patientIdFromRef];
    return {
      name: `${patientData.first_name} ${patientData.last_name}`,
      tbCode: patientData.tb_code,
      actualPatientDocId: patientData.id,
    };
  };

  // Handler for viewing a patient's details
  const handleViewPatient = (patientId: string, tbCode: string) => {
    if (!patientId) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Unable to view patient details. Patient ID is missing.",
      });
      return;
    }
    // This navigation is to PatientDetailPage, which expects patientId as Firestore Doc ID
    navigate(`/dashboard/patients/${patientId}?tb_code=${tbCode}`);
  };

  // Function to get the appropriate icon for a notification type
  const getNotificationIcon = (type: string | undefined) => {
    const safeType = type || "";

    switch (safeType) {
      case NOTIFICATION_TYPES.MISSED_DOSE:
        return <Pill className="h-5 w-5 text-red-500" />;
      case NOTIFICATION_TYPES.CHECKUP_REMINDER:
        return <Calendar className="h-5 w-5 text-blue-500" />;
      case NOTIFICATION_TYPES.LAB_RESULTS:
      case NOTIFICATION_TYPES.LAB_RESULTS_AVAILABLE:
        return <FileText className="h-5 w-5 text-green-500" />;
      case NOTIFICATION_TYPES.TREATMENT_MILESTONE:
        return <CheckCircle2 className="h-5 w-5 text-green-500" />;
      case NOTIFICATION_TYPES.ADHERENCE_CONCERN:
        return <AlertTriangle className="h-5 w-5 text-amber-500" />;
      case NOTIFICATION_TYPES.CRITICAL_ALERT:
        return <AlertCircle className="h-5 w-5 text-red-500" />;
      case NOTIFICATION_TYPES.PATIENT_PROGRESS:
        return <BarChart2 className="h-5 w-5 text-blue-500" />;
      default:
        return <Info className="h-5 w-5 text-gray-500" />;
    }
  };

  // Function to render the status badge
  const getStatusBadge = (status: string | undefined) => {
    switch (status) {
      case NOTIFICATION_STATUS.UNREAD:
        return (
          <Badge
            variant="outline"
            className="bg-blue-50 text-blue-700 border-blue-200"
          >
            <Clock className="mr-1 h-3 w-3" />
            Unread
          </Badge>
        );
      case NOTIFICATION_STATUS.READ:
        return (
          <Badge
            variant="outline"
            className="bg-gray-50 text-gray-700 border-gray-200"
          >
            <Eye className="mr-1 h-3 w-3" />
            Read
          </Badge>
        );
      case NOTIFICATION_STATUS.RESOLVED:
        return (
          <Badge
            variant="outline"
            className="bg-green-50 text-green-700 border-green-200"
          >
            <Check className="mr-1 h-3 w-3" />
            Resolved
          </Badge>
        );
      default:
        return (
          <Badge
            variant="outline"
            className="bg-gray-50 text-gray-700 border-gray-200"
          >
            Unknown
          </Badge>
        );
    }
  };

  // Loading skeleton
  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="w-full">
            <CardHeader className="pb-2">
              <div className="flex justify-between items-start">
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-5 w-20" />
              </div>
            </CardHeader>
            <CardContent className="pb-2">
              <Skeleton className="h-4 w-full mb-2" />
              <Skeleton className="h-4 w-4/5" />
            </CardContent>
            <CardFooter>
              <div className="flex justify-between w-full">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-8 w-24" />
              </div>
            </CardFooter>
          </Card>
        ))}
      </div>
    );
  }

  // Empty state
  if (notifications.length === 0) {
    return (
      <Card className="w-full">
        <CardContent className="flex flex-col items-center justify-center py-8">
          <Bell className="h-12 w-12 text-gray-300 mb-4" />
          <h3 className="text-xl font-medium text-gray-700 mb-1">
            No notifications
          </h3>
          <p className="text-gray-500 text-center">
            You don't have any notifications at the moment.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {notifications.map((notification) => {
        const patientInfo = getPatientInfo(notification);

        const notificationType = notification.notification_type
          ? String(notification.notification_type)
          : undefined;
        const status = notification.status
          ? String(notification.status)
          : undefined;
        const message = notification.message
          ? String(notification.message)
          : "";

        let formattedDate = "Unknown date";
        try {
          if (notification.created_at) {
            if (
              typeof notification.created_at === "object" &&
              "toDate" in notification.created_at &&
              typeof notification.created_at.toDate === "function"
            ) {
              formattedDate = format(
                notification.created_at.toDate(),
                "MMM d, yyyy 'at' h:mm a"
              );
            } else if (
              typeof notification.created_at === "string" ||
              typeof notification.created_at === "number"
            ) {
              formattedDate = format(
                new Date(notification.created_at),
                "MMM d, yyyy 'at' h:mm a"
              );
            }
          }
        } catch (e) {
          console.error("Error formatting notification date:", e);
        }

        const notificationId = notification.id ? String(notification.id) : "";

        return (
          <Card
            key={notificationId}
            className={cn(
              "w-full transition-all duration-300 ease-in-out",
              notification.status === NOTIFICATION_STATUS.UNREAD
                ? "bg-blue-50/50 border-blue-200 shadow-sm hover:shadow-md"
                : "bg-background border-border",
              notification.status === NOTIFICATION_STATUS.RESOLVED &&
                "opacity-70"
            )}
          >
            <CardHeader className="pb-2">
              <div className="flex justify-between items-start">
                <CardTitle className="text-base font-semibold leading-tight">
                  {message}
                </CardTitle>
                {getStatusBadge(status)}
              </div>
              {patientInfo.name !== "Unknown" && (
                <div className="text-xs text-muted-foreground mt-1">
                  Patient:{" "}
                  <span
                    className="hover:underline cursor-pointer"
                    onClick={() => {
                      const navigateToPatientId =
                        patientInfo.actualPatientDocId ||
                        notification.patient_ref?.id ||
                        "";
                      if (!navigateToPatientId) {
                        toast({
                          variant: "destructive",
                          title: "Error",
                          description:
                            "Patient identifier is missing for navigation.",
                        });
                        return;
                      }
                      handleViewPatient(
                        navigateToPatientId,
                        patientInfo.tbCode
                      );
                    }}
                  >
                    {patientInfo.name} ({patientInfo.tbCode})
                  </span>
                </div>
              )}
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground pt-1 pb-3">
              <div className="flex items-center">
                <Clock className="h-3 w-3 mr-1 inline" />
                {formattedDate}
              </div>
            </CardContent>
            <CardFooter className="flex justify-between items-center pt-3">
              <div className="flex items-center text-xs text-muted-foreground">
                {getNotificationIcon(notificationType)}
                <span className="ml-2">
                  {getNotificationTypeLabel(notificationType)}
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const navigateToPatientId =
                      patientInfo.actualPatientDocId ||
                      notification.patient_ref?.id ||
                      "";
                    if (!navigateToPatientId) {
                      toast({
                        variant: "destructive",
                        title: "Error",
                        description:
                          "Patient identifier is missing for navigation.",
                      });
                      return;
                    }
                    handleViewPatient(navigateToPatientId, patientInfo.tbCode);
                  }}
                  disabled={
                    !(
                      patientInfo.actualPatientDocId ||
                      notification.patient_ref?.id
                    )
                  }
                >
                  <User className="mr-2 h-4 w-4" />
                  View Patient
                </Button>
                <div className="flex gap-2">
                  {notification.status === NOTIFICATION_STATUS.UNREAD && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onMarkAsRead(notificationId)}
                    >
                      <Check className="h-4 w-4 mr-1" />
                      Mark as Read
                    </Button>
                  )}
                  {notification.status !== NOTIFICATION_STATUS.RESOLVED && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onMarkAsResolved(notificationId)}
                    >
                      <CheckCircle2 className="h-4 w-4 mr-1" />
                      Resolve
                    </Button>
                  )}
                </div>
              </div>
            </CardFooter>
          </Card>
        );
      })}

      {hasMore && (
        <div className="flex justify-center pt-4 pb-8">
          <Button
            variant="outline"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="w-40"
          >
            {loadingMore ? (
              <>
                <Skeleton className="h-4 w-4 mr-2 rounded-full" />
                Loading...
              </>
            ) : (
              "Load More"
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
