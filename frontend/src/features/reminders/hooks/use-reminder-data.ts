import { useState, useEffect, useRef } from "react";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  getDoc,
  orderBy,
  limit,
  startAfter,
  Timestamp,
  DocumentReference,
  DocumentData,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/components/ui/use-toast";
import { Reminder, Patient } from "../reminders-types";

const PAGE_SIZE = 20;

export function useReminderData(user: any) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [lastDoc, setLastDoc] = useState<DocumentData | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [pendingReminders, setPendingReminders] = useState<Reminder[]>([]);
  const isFirstLoad = useRef(true);
  const { toast } = useToast();

  // Fetch a page of reminders
  const fetchReminders = async (reset = false) => {
    try {
      if (reset) {
        setLoading(true);
        setPendingReminders([]);
      } else {
        setLoadingMore(true);
        setPendingReminders([]);
      }
      let q = collection(db, "reminders");
      let constraints: any[] = [orderBy("due_date", "asc"), limit(PAGE_SIZE)];
      // Server-side filters
      if (selectedPatient && selectedPatient !== "all") {
        const patientRef = doc(db, "patients", selectedPatient);
        constraints.push(where("patient_ref", "==", patientRef));
      }
      if (selectedType && selectedType !== "all") {
        constraints.push(where("reminder_type", "==", selectedType));
      }
      if (selectedStatus && selectedStatus !== "all") {
        constraints.push(where("status", "==", selectedStatus));
      }
      if (!reset && lastDoc) {
        constraints.push(startAfter(lastDoc));
      }
      const remindersQuery = query(q, ...constraints);
      const snapshot = await getDocs(remindersQuery);
      console.log("Fetched reminders:", snapshot.docs.length);

      // Batch fetch related data
      const patientRefs = new Set<string>();
      const userRefs = new Set<string>();
      snapshot.docs.forEach((doc) => {
        const reminderData = doc.data();
        if (reminderData.patient_ref?.path)
          patientRefs.add(reminderData.patient_ref.path);
      });

      // Batch fetch patients
      const patientDataMap: Record<string, any> = {};
      await Promise.all(
        Array.from(patientRefs).map(async (refPath) => {
          const patientDoc = await getDoc(doc(db, refPath));
          if (patientDoc.exists()) {
            patientDataMap[refPath] = patientDoc.data();
            if (patientDoc.data().user_ref?.path)
              userRefs.add(patientDoc.data().user_ref.path);
          }
        })
      );

      // Batch fetch users
      const userDataMap: Record<string, any> = {};
      await Promise.all(
        Array.from(userRefs).map(async (refPath) => {
          const userDoc = await getDoc(doc(db, refPath));
          if (userDoc.exists()) userDataMap[refPath] = userDoc.data();
        })
      );

      // Process reminder data
      const newReminders = snapshot.docs.map((doc) => {
        const reminderData = doc.data();
        const patientRefPath = reminderData.patient_ref?.path;
        const patientData = patientDataMap[patientRefPath] || {};
        const userRefPath = patientData.user_ref?.path;
        const userData = userDataMap[userRefPath] || {};
        const patientName =
          `${userData.first_name || ""} ${userData.last_name || ""}`.trim() ||
          "Unknown";
        return {
          id: doc.id,
          ...reminderData,
          due_date:
            reminderData.due_date instanceof Timestamp
              ? reminderData.due_date.toDate()
              : reminderData.due_date,
          sent_at:
            reminderData.sent_at instanceof Timestamp
              ? reminderData.sent_at.toDate()
              : reminderData.sent_at,
          acknowledged_at:
            reminderData.acknowledged_at instanceof Timestamp
              ? reminderData.acknowledged_at.toDate()
              : reminderData.acknowledged_at,
          patientName,
          patientData,
        } as Reminder;
      });

      if (reset) {
        setReminders(newReminders);
      } else {
        setPendingReminders(newReminders);
      }
      setLastDoc(snapshot.docs[snapshot.docs.length - 1] || null);
      setHasMore(snapshot.docs.length === PAGE_SIZE);
    } catch (error) {
      console.error("Error fetching reminders:", error);
      toast({
        title: "Error",
        description: "Failed to fetch reminders",
        variant: "destructive",
      });
    } finally {
      if (reset) {
        setLoading(false);
      } else {
        setLoadingMore(false);
      }
    }
  };

  // Fetch all patients for the filter dropdown
  const fetchPatients = async () => {
    try {
      const patientsQuery = query(collection(db, "patients"));
      const snapshot = await getDocs(patientsQuery);

      const patientPromises = snapshot.docs.map(async (doc) => {
        const patientData = doc.data();

        // Get user details for patient name
        let patientName = "Unknown";

        try {
          if (patientData.user_ref) {
            const userDoc = await getDoc(patientData.user_ref);
            if (userDoc.exists()) {
              const userData = userDoc.data() as DocumentData;
              patientName = `${userData.first_name || ""} ${
                userData.last_name || ""
              }`.trim();
            }
          }
        } catch (error) {
          console.error("Error fetching patient user details:", error);
        }

        return {
          id: doc.id,
          ...patientData,
          name: patientName,
          display: `${patientName} (${patientData.tb_code})`,
        } as Patient;
      });

      const patientData = await Promise.all(patientPromises);
      setPatients(patientData);
    } catch (error) {
      console.error("Error fetching patients:", error);
      toast({
        title: "Error",
        description: "Failed to fetch patients",
        variant: "destructive",
      });
    }
  };

  // Reset filters
  const resetFilters = () => {
    setSelectedPatient("all");
    setSelectedType("all");
    setSelectedStatus("all");
    setSearchQuery("");
    setActiveTab("all");
  };

  // Load data on component mount
  useEffect(() => {
    fetchPatients();
    fetchReminders(true);
    isFirstLoad.current = false;
    // eslint-disable-next-line
  }, [user]);

  // Reset pagination and reload reminders when filters change
  useEffect(() => {
    if (!isFirstLoad.current) fetchReminders(true);
    // eslint-disable-next-line
  }, [selectedPatient, selectedType, selectedStatus]);

  // When loadingMore finishes, append pendingReminders
  useEffect(() => {
    if (!loadingMore && pendingReminders.length > 0) {
      console.log("Appending", pendingReminders.length, "new reminders");
      setReminders((prev) => [...prev, ...pendingReminders]);
      setPendingReminders([]);
    }
  }, [loadingMore, pendingReminders]);

  return {
    reminders,
    patients,
    loading,
    loadingMore,
    selectedPatient,
    setSelectedPatient,
    selectedType,
    setSelectedType,
    selectedStatus,
    setSelectedStatus,
    searchQuery,
    setSearchQuery,
    activeTab,
    setActiveTab,
    hasMore,
    fetchReminders,
    fetchPatients,
    resetFilters,
    pendingReminders,
    lastDoc,
  };
}
