import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Notification } from "./notifications-schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { Badge } from "@/components/ui/badge";
import { format, subDays } from "date-fns";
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
  Loader2,
  Filter,
  X,
  Search,
  Tag,
  AlertTriangle,
  BarChart2,
  ArrowRight,
  FileText,
} from "lucide-react";
import { useNotifications } from "./notification-service";
import { notificationService } from "./notification-service";
import { useNavigate } from "react-router-dom";
import { doc, getDoc, DocumentData } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  NOTIFICATION_TYPES,
  NOTIFICATION_STATUS,
  getNotificationTypeLabel,
} from "./notification-constants";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Patient } from "@/services/patient-service";

// Date filtering options
const DATE_FILTERS = {
  ALL: "all",
  TODAY: "today",
  YESTERDAY: "yesterday",
  LAST_7_DAYS: "last_7_days",
  LAST_30_DAYS: "last_30_days",
  CUSTOM: "custom",
};

type PatientData = {
  id: string;
  first_name: string;
  last_name: string;
  tb_code: string;
};

export function NotificationsPage() {
  const navigate = useNavigate();
  const [notificationsList, setNotificationsList] = useState<Notification[]>(
    []
  );
  const [filteredNotifications, setFilteredNotifications] = useState<
    Notification[]
  >([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState(DATE_FILTERS.ALL);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [dateFilterError, setDateFilterError] = useState<string | null>(null);
  const [patientDataMap, setPatientDataMap] = useState<
    Record<string, PatientData>
  >({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [lastDoc, setLastDoc] = useState<DocumentData | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const [showFilters, setShowFilters] = useState(false);
  const PAGE_SIZE = 10;

  const { unreadCount, markAsRead, markAsResolved } = useNotifications();
  const { user } = useAuth();
  const { toast } = useToast();

  // Add a new state for tracking hover timeouts
  const [hoverTimeouts, setHoverTimeouts] = useState<
    Record<string, NodeJS.Timeout>
  >({});

  // Add new state for hover progress tracking
  const [hoveredNotification, setHoveredNotification] = useState<string | null>(
    null
  );

  // Add CSS for progress animation
  const progressAnimationStyles = `
    @keyframes circularProgress {
      0% {
        stroke-dasharray: 0 100;
      }
      100% {
        stroke-dasharray: 100 100;
      }
    }
    
    .hover-progress-ring {
      transition: opacity 0.2s;
      position: absolute;
      top: 50%;
      right: 10px;
      transform: translateY(-50%);
    }
    
    .progress-ring-circle {
      stroke-dasharray: 0 100;
      stroke-dashoffset: 0;
      transform-origin: center;
      animation: circularProgress 3s linear forwards;
    }
  `;

  // Update the hover timeout to 3 seconds (3000ms) instead of 1.5 seconds
  const handleNotificationHover = (notification: Notification) => {
    // Only handle unread notifications
    if (notification.status !== "Unread" || !notification.id) return;

    // Set the currently hovered notification to show progress animation
    setHoveredNotification(notification.id as string);

    // Set a timeout to mark as read after 3 seconds of hover
    const timeoutId = setTimeout(async () => {
      await handleMarkAsRead(notification.id as string);
      // Remove this timeout from the tracking state
      setHoverTimeouts((prev: Record<string, NodeJS.Timeout>) => {
        const newTimeouts = { ...prev };
        delete newTimeouts[notification.id as string];
        return newTimeouts;
      });
      // Reset hovered notification
      setHoveredNotification(null);
    }, 3000);

    // Store the timeout ID
    setHoverTimeouts((prev: Record<string, NodeJS.Timeout>) => ({
      ...prev,
      [notification.id as string]: timeoutId,
    }));
  };

  // Add function to handle when mouse leaves notification
  const handleNotificationLeave = (notificationId: string) => {
    // Clear the timeout if mouse leaves before it triggers
    if (hoverTimeouts[notificationId]) {
      clearTimeout(hoverTimeouts[notificationId]);
      setHoverTimeouts((prev: Record<string, NodeJS.Timeout>) => {
        const newTimeouts = { ...prev };
        delete newTimeouts[notificationId];
        return newTimeouts;
      });
    }
    // Reset hovered notification
    setHoveredNotification(null);
  };

  // Clean up timeouts when component unmounts
  useEffect(() => {
    return () => {
      // Clear all timeouts
      Object.values(hoverTimeouts).forEach((timeout) => clearTimeout(timeout));
    };
  }, [hoverTimeouts]);

  // Function to load initial notifications
  const loadInitialNotifications = useCallback(async () => {
    if (!user) return;

    setLoading(true);
    try {
      // Prepare filters
      const filters = {
        status: statusFilter !== "all" ? statusFilter : undefined,
        type: typeFilter !== "all" ? typeFilter : undefined,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
      };

      let userDocRef = null;
      let patientRef = null;

      // Create a valid document reference for the current user
      if (user.uid) {
        userDocRef = doc(db, "users", user.uid);

        // If user is a patient, get their patient document reference
        if (user.userType === "patient") {
          try {
            const userSnapshot = await getDoc(userDocRef);
            if (userSnapshot.exists()) {
              const userData = userSnapshot.data() as Patient;
              patientRef = userData.patient_ref;
            }
          } catch (error) {
            console.error("Error fetching patient reference:", error);
          }
        }
      }

      console.log("Fetching notifications with:", {
        userType: user.userType,
        userRef: userDocRef ? userDocRef.path : null,
        patientRef: patientRef ? patientRef.path : null,
      });

      // Get the first page of notifications
      const result = await notificationService.getPaginatedNotifications(
        user.userType !== "patient" ? userDocRef : null,
        patientRef,
        filters,
        null,
        PAGE_SIZE
      );

      console.log("Notifications result:", {
        count: result.notifications.length,
        hasMore: result.hasMore,
      });

      setNotificationsList(result.notifications);
      setFilteredNotifications(result.notifications);
      setLastDoc(result.lastDoc);
      setHasMore(result.hasMore);
    } catch (error) {
      console.error("Error loading notifications:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description:
          "There was an issue loading notifications. Please try refreshing the page.",
      });
      // Set empty lists to prevent UI from showing loading state indefinitely
      setNotificationsList([]);
      setFilteredNotifications([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [user, statusFilter, typeFilter, startDate, endDate, toast]);

  // Function to load more notifications
  const loadMoreNotifications = useCallback(async () => {
    if (!user || !hasMore || !lastDoc || loadingMore) return;

    setLoadingMore(true);
    try {
      // Prepare filters
      const filters = {
        status: statusFilter !== "all" ? statusFilter : undefined,
        type: typeFilter !== "all" ? typeFilter : undefined,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
      };

      let userDocRef = null;
      let patientRef = null;

      // Create a valid document reference for the current user
      if (user.uid) {
        userDocRef = doc(db, "users", user.uid);

        // If user is a patient, get their patient document reference
        if (user.userType === "patient") {
          try {
            const userSnapshot = await getDoc(userDocRef);
            if (userSnapshot.exists()) {
              const userData = userSnapshot.data() as Patient;
              patientRef = userData.patient_ref;
            }
          } catch (error) {
            console.error("Error fetching patient reference:", error);
          }
        }
      }

      // Get the next page of notifications
      const result = await notificationService.getPaginatedNotifications(
        user.userType !== "patient" ? userDocRef : null,
        patientRef,
        filters,
        lastDoc,
        PAGE_SIZE
      );

      // Append new notifications to the existing list
      setNotificationsList((prev) => [...prev, ...result.notifications]);
      setFilteredNotifications((prev) => [...prev, ...result.notifications]);
      setLastDoc(result.lastDoc);
      setHasMore(result.hasMore);
    } catch (error) {
      console.error("Error loading more notifications:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load more notifications. Please try again.",
      });
      // Do not modify state on error, maintain current notifications
    } finally {
      setLoadingMore(false);
    }
  }, [
    user,
    hasMore,
    lastDoc,
    loadingMore,
    statusFilter,
    typeFilter,
    startDate,
    endDate,
    toast,
  ]);

  // Setup intersection observer for infinite scrolling
  useEffect(() => {
    if (loadMoreRef.current && hasMore) {
      // Create new intersection observer
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting && !loadingMore && hasMore) {
            loadMoreNotifications();
          }
        },
        { threshold: 0.5 }
      );

      // Start observing the load more element
      observer.observe(loadMoreRef.current);
      observerRef.current = observer;

      // Cleanup
      return () => {
        if (observerRef.current) {
          observerRef.current.disconnect();
        }
      };
    }
  }, [hasMore, loadingMore, loadMoreNotifications]);

  // Load initial notifications when filters change
  useEffect(() => {
    if (user) {
      loadInitialNotifications();
    }
  }, [
    user,
    statusFilter,
    typeFilter,
    startDate,
    endDate,
    loadInitialNotifications,
  ]);

  // Fetch patient data for all notifications
  useEffect(() => {
    const fetchPatientData = async () => {
      if (notificationsList.length === 0) return;

      const dataMap: Record<string, PatientData> = {};

      // Create a Set to track unique patient references to avoid duplicate requests
      const uniquePatientRefs = new Set<string>();

      // Extract patient references from notifications
      notificationsList.forEach((notification) => {
        if (!notification.patient_ref) return;

        // Handle different forms of patient_ref
        let refPath = "";
        if (typeof notification.patient_ref === "string") {
          refPath = notification.patient_ref;
        } else if (
          notification.patient_ref &&
          typeof notification.patient_ref === "object"
        ) {
          // Handle DocumentReference objects
          if ("path" in notification.patient_ref) {
            refPath = notification.patient_ref.path;
          } else if ("id" in notification.patient_ref) {
            refPath = `patients/${notification.patient_ref.id}`;
          }
        }

        if (refPath) {
          uniquePatientRefs.add(refPath);
        }
      });

      console.log(
        `Fetching data for ${uniquePatientRefs.size} unique patients`
      );

      // Fetch data for each unique patient reference
      const fetchPromises = Array.from(uniquePatientRefs).map(
        async (refPath) => {
          try {
            // Skip invalid paths
            if (!refPath.includes("/")) {
              console.warn(`Invalid reference path: ${refPath}`);
              return;
            }

            const patientDocRef = doc(db, refPath);
            const patientDoc = await getDoc(patientDocRef);

            if (patientDoc.exists()) {
              const patientData = patientDoc.data();
              const tbCode = patientData.tb_code || "";

              // Get user information from user reference
              if (patientData.user_ref) {
                let userPath = "";

                // Handle different forms of user_ref
                if (typeof patientData.user_ref === "string") {
                  userPath = patientData.user_ref;
                } else if (
                  patientData.user_ref &&
                  typeof patientData.user_ref === "object"
                ) {
                  if ("path" in patientData.user_ref) {
                    userPath = patientData.user_ref.path;
                  } else if ("id" in patientData.user_ref) {
                    userPath = `users/${patientData.user_ref.id}`;
                  }
                }

                if (userPath) {
                  const userDocRef = doc(db, userPath);
                  const userDoc = await getDoc(userDocRef);

                  if (userDoc.exists()) {
                    const userData = userDoc.data();
                    dataMap[refPath] = {
                      id: patientDoc.id,
                      first_name: userData.first_name || "",
                      last_name: userData.last_name || "",
                      tb_code: tbCode,
                    };
                  }
                }
              }
            }
          } catch (error) {
            console.error(`Error fetching patient data for ${refPath}:`, error);
          }
        }
      );

      await Promise.all(fetchPromises);
      setPatientDataMap(dataMap);
    };

    if (notificationsList.length > 0) {
      fetchPatientData();
    }
  }, [notificationsList]);

  // Get patient name from a notification
  const getPatientInfo = (notification: Notification) => {
    if (!notification.patient_ref) return null;

    // Handle different forms of patient_ref
    let refPath = "";
    if (typeof notification.patient_ref === "string") {
      refPath = notification.patient_ref;
    } else if (
      notification.patient_ref &&
      typeof notification.patient_ref === "object"
    ) {
      // Handle DocumentReference objects
      if ("path" in notification.patient_ref) {
        refPath = notification.patient_ref.path;
      } else if ("id" in notification.patient_ref) {
        refPath = `patients/${notification.patient_ref.id}`;
      }
    }

    return refPath ? patientDataMap[refPath] || null : null;
  };

  // Apply filters when they change or notifications are updated
  useEffect(() => {
    // Only run this when we have notifications and when we're not initially loading
    if (!loading && notificationsList.length > 0) {
      applyFilters();
    }
  }, [notificationsList, searchQuery, loading]); // Only reapply client-side filters when these change

  // Apply filters when they change or notifications are updated
  const applyFilters = useCallback(() => {
    // Client-side filtering is only for searchQuery
    // The other filters are applied server-side in the loadInitialNotifications function

    if (!searchQuery.trim()) {
      // If no search query, just use the fetched list
      setFilteredNotifications(notificationsList);
      return;
    }

    const filtered = notificationsList.filter((notification) => {
      // Search filter
      const search = searchQuery.toLowerCase().trim();

      // Message content
      const messageMatch =
        notification.message?.toLowerCase()?.includes(search) || false;

      // TB code matching
      const tbCodeMatch =
        notification.tb_code?.toLowerCase()?.includes(search) || false;

      // Check for patient name match if we have patient data
      let patientNameMatch = false;
      const patientInfo = getPatientInfo(notification);

      if (patientInfo) {
        const fullName =
          `${patientInfo.first_name} ${patientInfo.last_name}`.toLowerCase();
        patientNameMatch = fullName.includes(search);
      }

      return messageMatch || tbCodeMatch || patientNameMatch;
    });

    setFilteredNotifications(filtered);
  }, [notificationsList, searchQuery, patientDataMap]);

  // Handle status filter change
  const handleStatusFilterChange = (value: string) => {
    let statusValue = value;
    if (value === "unread") statusValue = NOTIFICATION_STATUS.UNREAD;
    if (value === "read") statusValue = NOTIFICATION_STATUS.READ;
    setStatusFilter(statusValue);
    // Server-side filtering will be applied when loadInitialNotifications is called
  };

  // Handle type filter change
  const handleTypeFilterChange = (value: string) => {
    setTypeFilter(value);
    // Server-side filtering will be applied when loadInitialNotifications is called
  };

  // Handle start date change
  const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newStartDate = e.target.value;
    setStartDate(newStartDate);
    validateDateInputs(newStartDate, endDate);
  };

  // Handle end date change
  const handleEndDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newEndDate = e.target.value;
    setEndDate(newEndDate);
    validateDateInputs(startDate, newEndDate);
  };

  // Clear date filters
  const clearDateFilters = () => {
    setStartDate("");
    setEndDate("");
    setDateFilterError(null);
  };

  // Navigate to patient detail page
  const handleViewPatient = (patientId: string, tbCode: string) => {
    // Navigate to the patient details page
    if (patientId) {
      navigate(`/dashboard/patients/${patientId}`);
    } else if (tbCode) {
      // Fallback to searching by TB code if we have it
      navigate(`/dashboard/patients?search=${tbCode}`);
    } else {
      toast({
        title: "Error",
        description: "Could not find patient information",
        variant: "destructive",
      });
    }
  };

  // Listen for notification status changes
  useEffect(() => {
    const handleNotificationStatusChange = () => {
      if (user) {
        console.log("Notification status changed, reloading notifications...");
        loadInitialNotifications();
      }
    };

    // Add event listener for notification status changes
    window.addEventListener(
      "notification-status-change",
      handleNotificationStatusChange
    );

    // Cleanup
    return () => {
      window.removeEventListener(
        "notification-status-change",
        handleNotificationStatusChange
      );
    };
  }, [user, loadInitialNotifications]);

  // Handle marking notification as read
  const handleMarkAsRead = async (notificationId: string) => {
    try {
      const success = await markAsRead(notificationId);

      if (success) {
        toast({
          title: "Success",
          description: "Notification marked as read.",
        });
        // Dispatch event to reload notifications
        window.dispatchEvent(new Event("notification-status-change"));
      } else {
        toast({
          title: "Error",
          description: "Failed to mark notification as read.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error marking notification as read:", error);
      toast({
        title: "Error",
        description: "Failed to mark notification as read.",
        variant: "destructive",
      });
    }
  };

  // Handle marking notification as resolved
  const handleMarkAsResolved = async (notificationId: string) => {
    try {
      const success = await markAsResolved(notificationId);

      if (success) {
        toast({
          title: "Success",
          description: "Notification marked as resolved.",
        });
        // Dispatch event to reload notifications
        window.dispatchEvent(new Event("notification-status-change"));
      } else {
        toast({
          title: "Error",
          description: "Failed to mark notification as resolved.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error marking notification as resolved:", error);
      toast({
        title: "Error",
        description: "Failed to mark notification as resolved.",
        variant: "destructive",
      });
    }
  };

  // Handle marking all notifications as read
  const handleMarkAllAsRead = async () => {
    try {
      let success = true;
      for (const notification of notificationsList) {
        if (notification.status === "Unread" && notification.id) {
          const result = await markAsRead(notification.id);
          if (!result) success = false;
        }
      }

      if (success) {
        toast({
          title: "Success",
          description: "All notifications marked as read.",
        });
        // Reload the list
        window.dispatchEvent(new Event("notification-status-change"));
      } else {
        toast({
          title: "Warning",
          description: "Some notifications could not be marked as read.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error marking all notifications as read:", error);
      toast({
        title: "Error",
        description: "Failed to mark notifications as read.",
        variant: "destructive",
      });
    }
  };

  // Helper function to get notification icon
  const getNotificationIcon = (type: string | undefined) => {
    // Handle undefined or invalid type
    if (!type) {
      console.warn(
        "[NotificationsPage] Undefined notification type encountered"
      );
      return <Bell className="h-5 w-5 text-primary" />;
    }

    // Normalized type checking to handle both camelCase and SNAKE_CASE formats
    const normalizedType = type.toUpperCase();
    // Remove leading underscore if present
    const cleanType = normalizedType.startsWith("_")
      ? normalizedType.substring(1)
      : normalizedType;

    if (cleanType === "MISSEDDOSE" || cleanType === "MISSED_DOSE") {
      return <Pill className="h-5 w-5 text-destructive" />;
    } else if (
      cleanType === "CRITICALALERT" ||
      cleanType === "CRITICAL_ALERT"
    ) {
      return <AlertCircle className="h-5 w-5 text-destructive" />;
    } else if (
      cleanType === "ADVERSEREACTION" ||
      cleanType === "ADVERSE_REACTION"
    ) {
      return <AlertCircle className="h-5 w-5 text-destructive" />;
    } else if (
      cleanType === "CHECKUPREMINDER" ||
      cleanType === "CHECKUP_REMINDER"
    ) {
      return <Calendar className="h-5 w-5 text-primary" />;
    } else if (
      cleanType === "CHECKUPCOMPLETE" ||
      cleanType === "CHECKUP_COMPLETE"
    ) {
      return <CheckCircle2 className="h-5 w-5 text-success" />;
    } else if (
      cleanType === "TREATMENTPHASECOMPLETE" ||
      cleanType === "TREATMENT_PHASE_COMPLETE" ||
      cleanType === "PHASE_COMPLETED"
    ) {
      return <CheckCircle2 className="h-5 w-5 text-success" />;
    } else if (
      cleanType === "SYSTEMMESSAGE" ||
      cleanType === "SYSTEM_MESSAGE" ||
      cleanType === "SYSTEM_ANNOUNCEMENT"
    ) {
      return <Info className="h-5 w-5 text-primary" />;
    } else if (
      cleanType === "MEDICATION_REMINDER" ||
      cleanType === "MEDICATIONREMINDER"
    ) {
      return <Clock className="h-5 w-5 text-primary" />;
    } else if (
      cleanType === "MEDICATION_REFILL" ||
      cleanType === "MEDICATIONREFILL"
    ) {
      return <Pill className="h-5 w-5 text-primary" />;
    } else if (
      cleanType === "WEIGHT_BAND_CHANGE" ||
      cleanType === "WEIGHTBANDCHANGE"
    ) {
      return <BarChart2 className="h-5 w-5 text-warning" />;
    } else if (
      cleanType === "PHASE_TRANSITION" ||
      cleanType === "PHASETRANSITION" ||
      cleanType === "TREATMENT_PHASE_CHANGE"
    ) {
      return <ArrowRight className="h-5 w-5 text-primary" />;
    } else if (
      cleanType === "LAB_RESULTS" ||
      cleanType === "LABRESULTS" ||
      cleanType === "LAB_RESULT_AVAILABLE"
    ) {
      return <FileText className="h-5 w-5 text-primary" />;
    } else if (cleanType === "ADHERENCE_ISSUE") {
      return <AlertTriangle className="h-5 w-5 text-warning" />;
    } else {
      console.warn(
        `[NotificationsPage] Unknown notification type: ${normalizedType}`
      );
      return <Bell className="h-5 w-5 text-primary" />;
    }
  };

  // Safely get notification type as string
  const getSafeNotificationType = (type: any): string => {
    // If it's already a string, return it directly
    if (typeof type === "string") {
      // Try to convert camelCase to SNAKE_CASE if needed
      if (/[a-z]/.test(type) && /[A-Z]/.test(type)) {
        return type.replace(/([A-Z])/g, "_$1").toUpperCase();
      }
      return type;
    }

    // If it's null or undefined, return a default
    if (type === null || type === undefined) {
      return "SYSTEM_MESSAGE";
    }

    // If it's an object with a type property
    if (
      typeof type === "object" &&
      type !== null &&
      "type" in type &&
      typeof type.type === "string"
    ) {
      return type.type;
    }

    // Try to stringify if possible
    try {
      if (
        type !== null &&
        typeof type === "object" &&
        typeof type.toString === "function"
      ) {
        const str = type.toString();
        if (str && str !== "[object Object]") {
          return str;
        }
      }
    } catch (e) {
      // Ignore errors in toString
    }

    // Default fallback
    return "SYSTEM_MESSAGE";
  };

  // Safely get string property from potentially unknown object
  const getSafeString = (obj: unknown, prop: string): string => {
    if (!obj || typeof obj !== "object") {
      return "";
    }

    const value = (obj as any)[prop];
    if (typeof value === "string") {
      return value;
    }

    return "";
  };

  // Helper function to get status badge
  const getStatusBadge = (status: string | undefined) => {
    if (!status) {
      return (
        <Badge variant="outline" className="ml-2">
          Unknown
        </Badge>
      );
    }
    switch (status) {
      case "Unread":
        return (
          <Badge variant="default" className="ml-2">
            New
          </Badge>
        );
      case "Read":
        return (
          <Badge variant="secondary" className="ml-2">
            Read
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="ml-2">
            {status}
          </Badge>
        );
    }
  };

  // Validate date inputs
  const validateDateInputs = (start: string, end: string): boolean => {
    // Clear any existing error
    setDateFilterError(null);

    // If both dates are empty, that's valid
    if (!start && !end) {
      return true;
    }

    // If we have an end date but no start date, that's valid (all notifications up to end date)
    if (!start && end) {
      return true;
    }

    // If we have a start date but no end date, that's valid (all notifications from start date)
    if (start && !end) {
      return true;
    }

    // If we have both dates, ensure end date is not before start date
    const startDateObj = new Date(start);
    const endDateObj = new Date(end);

    // Check if dates are valid
    if (isNaN(startDateObj.getTime())) {
      setDateFilterError("Invalid start date");
      return false;
    }

    if (isNaN(endDateObj.getTime())) {
      setDateFilterError("Invalid end date");
      return false;
    }

    // Compare dates
    if (startDateObj > endDateObj) {
      setDateFilterError("End date cannot be before start date");
      return false;
    }

    return true;
  };

  // Handle date filter change
  const handleDateFilterChange = (value: string) => {
    setDateFilter(value);

    // Reset custom date inputs if not using custom range
    if (value !== DATE_FILTERS.CUSTOM) {
      // Calculate date range based on filter
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      let startDateValue = "";
      let endDateValue = "";

      switch (value) {
        case DATE_FILTERS.TODAY:
          startDateValue = today.toISOString().split("T")[0];
          endDateValue = today.toISOString().split("T")[0];
          break;
        case DATE_FILTERS.YESTERDAY:
          const yesterday = subDays(today, 1);
          startDateValue = yesterday.toISOString().split("T")[0];
          endDateValue = yesterday.toISOString().split("T")[0];
          break;
        case DATE_FILTERS.LAST_7_DAYS:
          startDateValue = subDays(today, 7).toISOString().split("T")[0];
          endDateValue = today.toISOString().split("T")[0];
          break;
        case DATE_FILTERS.LAST_30_DAYS:
          startDateValue = subDays(today, 30).toISOString().split("T")[0];
          endDateValue = today.toISOString().split("T")[0];
          break;
        case DATE_FILTERS.ALL:
        default:
          // Clear dates for "All"
          startDateValue = "";
          endDateValue = "";
      }

      setStartDate(startDateValue);
      setEndDate(endDateValue);
      setDateFilterError(null);
    }
  };

  // Handle search change
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  };

  // Reset all filters
  const resetAllFilters = () => {
    setStatusFilter("all");
    setTypeFilter("all");
    setDateFilter(DATE_FILTERS.ALL);
    setStartDate("");
    setEndDate("");
    setSearchQuery("");
    setDateFilterError(null);
  };

  // Add a custom HoverProgressCircle component
  const HoverProgressCircle = () => {
    const [progress, setProgress] = useState(0);

    useEffect(() => {
      const interval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 100) {
            clearInterval(interval);
            return 100;
          }
          return prev + 100 / 30; // 30 steps over 3 seconds
        });
      }, 100); // Update every 100ms

      return () => clearInterval(interval);
    }, []);

    const radius = 8;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (progress / 100) * circumference;

    return (
      <div className="absolute top-2 right-2 z-10">
        <div className="relative h-6 w-6 flex items-center justify-center">
          <svg width="24" height="24" viewBox="0 0 24 24">
            {/* Background circle */}
            <circle
              cx="12"
              cy="12"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              opacity="0.2"
            />
            {/* Progress circle */}
            <circle
              cx="12"
              cy="12"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 12 12)"
            />
          </svg>
          <span className="absolute text-[8px] font-medium">
            {Math.ceil((3 * (100 - progress)) / 100)}s
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="container max-w-screen-xl mx-auto py-4 sm:py-6 px-3 sm:px-4 lg:px-6 space-y-4 sm:space-y-6">
      {/* Add a style tag for the animation */}
      <style dangerouslySetInnerHTML={{ __html: progressAnimationStyles }} />

      {/* Header and filters section */}
      <div className="flex flex-col gap-3 sm:gap-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Notifications
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-1">
              Stay updated on important events and alerts
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
            {unreadCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="flex items-center justify-center gap-1 min-h-[40px] w-full sm:w-auto"
                onClick={handleMarkAllAsRead}
              >
                <Check className="h-4 w-4" />
                <span className="text-sm">Mark all as read</span>
              </Button>
            )}
            <Button
              variant={showFilters ? "default" : "outline"}
              size="sm"
              className="flex items-center justify-center gap-1 min-h-[40px] w-full sm:w-auto"
              onClick={() => setShowFilters(!showFilters)}
            >
              <Filter className="h-4 w-4" />
              <span className="text-sm">
                {showFilters ? "Hide Filters" : "Filters"}
              </span>
              {(statusFilter !== "all" ||
                typeFilter !== "all" ||
                dateFilter !== DATE_FILTERS.ALL ||
                searchQuery) && (
                <Badge className="ml-1 px-1.5 py-0 h-5" variant="secondary">
                  {(statusFilter !== "all" ? 1 : 0) +
                    (typeFilter !== "all" ? 1 : 0) +
                    (dateFilter !== DATE_FILTERS.ALL ? 1 : 0) +
                    (searchQuery ? 1 : 0)}
                </Badge>
              )}
            </Button>
          </div>
        </div>

        {/* Status filter tabs - Enhanced for mobile */}
        <div className="flex items-center justify-start border-b">
          <Tabs
            value={statusFilter}
            onValueChange={handleStatusFilterChange}
            className="w-full"
          >
            <TabsList className="h-10 bg-transparent w-full justify-start overflow-x-auto">
              <TabsTrigger
                value="all"
                className="data-[state=active]:bg-background rounded-none border-b-2 border-transparent data-[state=active]:border-primary text-sm whitespace-nowrap"
              >
                All
              </TabsTrigger>
              <TabsTrigger
                value="unread"
                className="relative data-[state=active]:bg-background rounded-none border-b-2 border-transparent data-[state=active]:border-primary text-sm whitespace-nowrap"
              >
                Unread
                {unreadCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-2 px-1.5 py-0.5 text-xs"
                  >
                    {unreadCount}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="read"
                className="data-[state=active]:bg-background rounded-none border-b-2 border-transparent data-[state=active]:border-primary text-sm whitespace-nowrap"
              >
                Read
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Advanced filters - Mobile optimized */}
        {showFilters && (
          <Card className="mb-4 border border-border/50 shadow-sm">
            <CardHeader className="pb-3 px-4 sm:px-6 py-4">
              <div className="flex justify-between items-center">
                <CardTitle className="text-base sm:text-lg font-medium">
                  Filter Notifications
                </CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetAllFilters}
                  className="h-8 px-2"
                >
                  <X className="h-4 w-4 mr-1" />
                  <span className="text-sm">Reset</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="px-4 sm:px-6 pb-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {/* Search filter */}
                <div className="space-y-2 xl:col-span-2">
                  <Label
                    htmlFor="search-filter"
                    className="text-sm font-medium"
                  >
                    Search
                  </Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="search-filter"
                      placeholder="Search patients, TB code, messages..."
                      value={searchQuery}
                      onChange={handleSearchChange}
                      className="pl-10 h-10 text-sm"
                    />
                    {searchQuery && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                        onClick={() => setSearchQuery("")}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Type filter */}
                <div className="space-y-2">
                  <Label htmlFor="type-filter" className="text-sm font-medium">
                    Type
                  </Label>
                  <Select
                    value={typeFilter}
                    onValueChange={handleTypeFilterChange}
                  >
                    <SelectTrigger id="type-filter" className="h-10">
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      {Object.values(NOTIFICATION_TYPES).map((type) => (
                        <SelectItem key={type} value={type} className="text-sm">
                          {getNotificationTypeLabel(type)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Date filter */}
                <div className="space-y-2">
                  <Label htmlFor="date-filter" className="text-sm font-medium">
                    Date Range
                  </Label>
                  <Select
                    value={dateFilter}
                    onValueChange={handleDateFilterChange}
                  >
                    <SelectTrigger id="date-filter" className="h-10">
                      <SelectValue placeholder="Select date range" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={DATE_FILTERS.ALL}>Any Time</SelectItem>
                      <SelectItem value={DATE_FILTERS.TODAY}>Today</SelectItem>
                      <SelectItem value={DATE_FILTERS.YESTERDAY}>
                        Yesterday
                      </SelectItem>
                      <SelectItem value={DATE_FILTERS.LAST_7_DAYS}>
                        Last 7 Days
                      </SelectItem>
                      <SelectItem value={DATE_FILTERS.LAST_30_DAYS}>
                        Last 30 Days
                      </SelectItem>
                      <SelectItem value={DATE_FILTERS.CUSTOM}>
                        Custom Range
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Custom date range inputs */}
              {dateFilter === DATE_FILTERS.CUSTOM && (
                <div className="grid gap-4 sm:grid-cols-2 mt-4">
                  <div className="space-y-2">
                    <Label htmlFor="start-date" className="text-sm font-medium">
                      Start Date
                    </Label>
                    <Input
                      id="start-date"
                      type="date"
                      value={startDate}
                      onChange={handleStartDateChange}
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="end-date" className="text-sm font-medium">
                      End Date
                    </Label>
                    <Input
                      id="end-date"
                      type="date"
                      value={endDate}
                      onChange={handleEndDateChange}
                      className="h-10"
                    />
                  </div>
                  {dateFilterError && (
                    <div className="col-span-1 sm:col-span-2">
                      <p className="text-destructive text-sm flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{dateFilterError}</span>
                      </p>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Notification count and filtering feedback */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 py-2">
          <div className="text-sm text-muted-foreground">
            {loading ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading notifications...</span>
              </span>
            ) : (
              <span>
                {filteredNotifications.length === 0
                  ? "No notifications found"
                  : `Showing ${filteredNotifications.length} ${
                      filteredNotifications.length === 1
                        ? "notification"
                        : "notifications"
                    }`}
                {(statusFilter !== "all" ||
                  typeFilter !== "all" ||
                  dateFilter !== DATE_FILTERS.ALL ||
                  searchQuery) && (
                  <span className="italic ml-1 text-muted-foreground/80">
                    with active filters
                  </span>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Notifications list - Enhanced for mobile */}
        {loading ? (
          <div className="flex flex-col justify-center items-center h-48 sm:h-64">
            <Loader2 className="h-8 w-8 sm:h-10 sm:w-10 animate-spin text-primary/70 mb-4" />
            <p className="text-sm sm:text-base text-muted-foreground">
              Loading notifications...
            </p>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="border border-dashed rounded-lg bg-muted/40">
            <div className="flex flex-col items-center justify-center py-8 sm:py-12 text-center px-4">
              <Bell className="h-10 w-10 sm:h-12 sm:w-12 mb-3 sm:mb-4 text-muted-foreground/50" />
              <h3 className="text-base sm:text-lg font-medium">
                No notifications found
              </h3>
              <p className="text-sm sm:text-base text-muted-foreground max-w-md mt-1 leading-relaxed">
                {notificationsList.length === 0
                  ? "You don't have any notifications yet. You'll be notified about important events here."
                  : "No notifications match your current filters. Try adjusting your filter criteria."}
              </p>
              {notificationsList.length > 0 &&
                filteredNotifications.length === 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4"
                    onClick={resetAllFilters}
                  >
                    Clear all filters
                  </Button>
                )}
            </div>
          </div>
        ) : (
          <div className="space-y-3 sm:space-y-4">
            {filteredNotifications.map((notification) => (
              <Card
                key={notification.id as string}
                className={`overflow-hidden transition-all relative border border-border/50 shadow-sm hover:shadow-md ${
                  notification.status === "Unread"
                    ? "border-l-4 border-l-primary"
                    : ""
                }`}
                onMouseEnter={() => handleNotificationHover(notification)}
                onMouseLeave={() =>
                  handleNotificationLeave(notification.id as string)
                }
              >
                {/* Progress Animation */}
                {hoveredNotification === notification.id &&
                  notification.status === "Unread" && <HoverProgressCircle />}
                <div className="flex flex-col sm:flex-row gap-0 sm:gap-4">
                  <div className="hidden sm:flex sm:w-16 justify-center items-start pt-4 sm:border-r">
                    <div className="p-2 rounded-full bg-muted">
                      {getNotificationIcon(
                        getSafeNotificationType(notification.notification_type)
                      )}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0 p-4">
                    <div className="flex flex-col gap-3">
                      {/* Header row with type, status and date */}
                      <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          {/* Mobile icon */}
                          <div className="sm:hidden p-1.5 rounded-full bg-muted">
                            {getNotificationIcon(
                              getSafeNotificationType(
                                notification.notification_type
                              )
                            )}
                          </div>
                          <span className="font-medium text-xs sm:text-sm bg-primary/10 text-primary rounded-full px-2 sm:px-3 py-1 inline-flex items-center">
                            {getNotificationTypeLabel(
                              getSafeNotificationType(
                                notification.notification_type
                              )
                            )}
                          </span>
                          {getStatusBadge(notification.status)}
                        </div>
                        <div className="text-xs text-muted-foreground shrink-0">
                          {notification.created_at
                            ? typeof notification.created_at === "object" &&
                              notification.created_at !== null &&
                              "toDate" in notification.created_at &&
                              typeof notification.created_at.toDate ===
                                "function"
                              ? format(
                                  notification.created_at.toDate(),
                                  "MMM d, yyyy • h:mm a"
                                )
                              : format(
                                  new Date(notification.created_at),
                                  "MMM d, yyyy • h:mm a"
                                )
                            : "Unknown date"}
                        </div>
                      </div>

                      {/* Message */}
                      <p className="text-sm sm:text-base leading-relaxed">
                        {getSafeString(notification, "message")}
                      </p>

                      {/* Footer with patient info and actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-3 text-muted-foreground hover:text-foreground text-xs"
                          onClick={() =>
                            handleViewPatient(
                              notification.patient_ref?.id || "",
                              notification.tb_code || ""
                            )
                          }
                        >
                          <Eye className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                          <span>Patient</span>
                        </Button>
                        {notification.status !== "Read" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-3 text-muted-foreground hover:text-foreground text-xs"
                            onClick={() =>
                              handleMarkAsRead(notification.id as string)
                            }
                          >
                            <Check className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                            <span>Read</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            ))}

            {/* Load more reference - Enhanced for mobile */}
            {hasMore && (
              <div ref={loadMoreRef} className="py-4 flex justify-center">
                {loadingMore ? (
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 sm:h-5 sm:w-5 animate-spin" />
                    <span className="text-sm sm:text-base">
                      Loading more notifications...
                    </span>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    onClick={loadMoreNotifications}
                    disabled={loadingMore}
                    className="w-full sm:w-auto"
                  >
                    Load more notifications
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// The separate NotificationBell component is no longer needed as we're using
// the real-time notification system directly in the dashboard layout
