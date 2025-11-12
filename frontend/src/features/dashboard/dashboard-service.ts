// dashboard-service.ts

import {
  collection,
  getDocs,
  query,
  where,
  Timestamp,
  orderBy,
  limit,
  doc,
  getDoc,
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  format,
  subDays,
  addDays,
  differenceInYears,
  startOfMonth,
  endOfDay,
  startOfDay,
} from "date-fns";
import { User } from "@/features/auth/auth-types";
import { DashboardData, FilterState } from "./types";
import { COLLECTIONS } from "@/lib/constants/collections"; // Import COLLECTIONS

import {
  AnalyticsSummary,
  BarangayDistribution, // Updated from RegionDistribution
  TreatmentPhaseDistribution,
  AdherenceTrend,
  AgeGroupDistribution,
  OutcomeSummary,
  RecentActivity,
  UpcomingCheckupItem, // Import the new type
} from "./types";

// Fetch analytics summary
export async function fetchAnalyticsSummary(
  filter: FilterState
): Promise<AnalyticsSummary> {
  try {
    console.log(
      "[Dashboard Service] Fetching analytics summary with filter:",
      filter
    );

    const { startDate, endDate } = filter;
    let startDateFilter: Date | null = null;
    let endDateFilter: Date | null = null;

    if (startDate) {
      startDateFilter = startOfDay(new Date(startDate));
    }
    if (endDate) {
      endDateFilter = endOfDay(new Date(endDate));
    }

    // Count total patients from patients collection - Ensure this is a direct count
    const patientsCollectionRef = collection(db, COLLECTIONS.PATIENTS);
    const totalPatientsSnapshot = await getDocs(patientsCollectionRef); // Get all documents
    const totalPatients = totalPatientsSnapshot.size;
    console.log(
      "[Dashboard Service] Total patients from patients collection (direct count):",
      totalPatients
    );

    // Active treatment plans from treatment_plan collection
    let activePlansQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("status", "==", "Ongoing")
    );
    if (startDateFilter && endDateFilter) {
      activePlansQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PLAN),
        where("status", "==", "Ongoing"),
        where("start_date", "<=", endDateFilter) // Assuming plans started before or within the period
        // No direct end_date check for "active during period" without complex queries
      );
    }
    const activePlansSnapshot = await getDocs(activePlansQuery);
    const activeTreatmentPlans = activePlansSnapshot.size;
    console.log(
      "[Dashboard Service] Active treatment plans:",
      activeTreatmentPlans
    );

    // New patients this month (or within filter range)
    const startForNewPatients = startDateFilter || startOfMonth(new Date());
    const endForNewPatients = endDateFilter || new Date(); // today if no end date

    const newPatientsQuery = query(
      patientsCollectionRef,
      where("created_at", ">=", startForNewPatients),
      where("created_at", "<=", endForNewPatients)
    );
    const newPatientsSnapshot = await getDocs(newPatientsQuery);
    const newPatientsThisPeriod = newPatientsSnapshot.size;
    console.log(
      "[Dashboard Service] New patients in period:",
      newPatientsThisPeriod
    );

    // Upcoming Checkups (next 7 days from today, not filter dependent usually)
    const today = startOfDay(new Date());
    const nextSevenDays = endOfDay(addDays(today, 7));
    const upcomingCheckupsQuery = query(
      collection(db, COLLECTIONS.MONTHLY_CHECKUP),
      where("next_checkup_date", ">=", today),
      where("next_checkup_date", "<=", nextSevenDays)
      // where("status", "!=", "Completed") // Assuming a status field exists
    );
    const upcomingCheckupsSnapshot = await getDocs(upcomingCheckupsQuery);
    const upcomingCheckups = upcomingCheckupsSnapshot.size;
    console.log("[Dashboard Service] Upcoming checkups:", upcomingCheckups);

    // Alerts (unread notifications)
    const alertsQuery = query(
      collection(db, COLLECTIONS.NOTIFICATIONS),
      where("status", "==", "Unread")
      // Potentially add date filter if alerts should be within the filter period
    );
    const alertsSnapshot = await getDocs(alertsQuery);
    const alerts = alertsSnapshot.size;
    console.log("[Dashboard Service] Alerts:", alerts);

    // Medication Intakes Pending
    let medicationIntakesPendingQuery = query(
      collection(db, COLLECTIONS.MEDICATION_INTAKES),
      where("adherence_status", "==", "Pending")
    );
    if (startDateFilter && endDateFilter) {
      medicationIntakesPendingQuery = query(
        collection(db, COLLECTIONS.MEDICATION_INTAKES),
        where("adherence_status", "==", "Pending"),
        where("created_at", ">=", startDateFilter),
        where("created_at", "<=", endDateFilter)
      );
    }
    const medicationIntakesPendingSnapshot = await getDocs(
      medicationIntakesPendingQuery
    );
    const medicationIntakesPending = medicationIntakesPendingSnapshot.size;
    console.log(
      "[Dashboard Service] Medication intakes pending:",
      medicationIntakesPending
    );

    // Treatment Success Rate
    const treatmentPlanCollectionRef = collection(
      db,
      COLLECTIONS.TREATMENT_PLAN
    );
    let completedPlansQuery = query(
      treatmentPlanCollectionRef,
      where("status", "==", "Completed")
    );
    let failedPlansQuery = query(
      treatmentPlanCollectionRef,
      where("status", "in", ["Failed", "Abandoned"])
    ); // or just "Failed"

    if (startDateFilter && endDateFilter) {
      // This assumes 'updated_at' reflects when the plan reached its final status
      completedPlansQuery = query(
        treatmentPlanCollectionRef,
        where("status", "==", "Completed"),
        where("updated_at", ">=", startDateFilter),
        where("updated_at", "<=", endDateFilter)
      );
      failedPlansQuery = query(
        treatmentPlanCollectionRef,
        where("status", "in", ["Failed", "Abandoned"]),
        where("updated_at", ">=", startDateFilter),
        where("updated_at", "<=", endDateFilter)
      );
    }

    const completedPlansSnapshot = await getDocs(completedPlansQuery);
    const failedPlansSnapshot = await getDocs(failedPlansQuery);
    const totalCompletedOrFailed =
      completedPlansSnapshot.size + failedPlansSnapshot.size;
    const treatmentSuccessRate =
      totalCompletedOrFailed > 0
        ? Math.round(
            (completedPlansSnapshot.size / totalCompletedOrFailed) * 100
          )
        : 0;
    console.log(
      "[Dashboard Service] Treatment success rate:",
      treatmentSuccessRate
    );

    // Calculate Adherence Rate from medication_intakes
    let totalTaken = 0;
    let totalMissed = 0;
    let medicationIntakesQueryAdherence = query(
      collection(db, COLLECTIONS.MEDICATION_INTAKES),
      where("adherence_status", "in", ["Completed", "Missed"])
    );

    if (startDateFilter && endDateFilter) {
      medicationIntakesQueryAdherence = query(
        collection(db, COLLECTIONS.MEDICATION_INTAKES),
        where("adherence_status", "in", ["Completed", "Missed"]),
        where("intake_time", ">=", startDateFilter),
        where("intake_time", "<=", endDateFilter)
      );
    } else {
      // If no date filter, consider all intakes for overall adherence
      // This might be computationally expensive for large datasets without specific date constraints.
      // Consider if an overall adherence without date filter is truly needed or if it should default to a recent period.
      console.warn(
        "[Dashboard Service] Calculating overall adherence rate without a date filter. This might be resource-intensive."
      );
    }

    const intakesSnapshotAdherence = await getDocs(
      medicationIntakesQueryAdherence
    );
    intakesSnapshotAdherence.forEach((doc) => {
      const intakeData = doc.data();
      if (intakeData.adherence_status === "Completed") {
        totalTaken++;
      }
      if (intakeData.adherence_status === "Missed") {
        totalMissed++;
      }
    });

    const totalAdherenceIntakes = totalTaken + totalMissed;
    const adherenceRate =
      totalAdherenceIntakes > 0
        ? Math.round((totalTaken / totalAdherenceIntakes) * 100)
        : 0;
    console.log(
      "[Dashboard Service] Calculated adherence rate:",
      adherenceRate,
      "(Completed:",
      totalTaken,
      ", Missed:",
      totalMissed,
      ")"
    );

    return {
      totalPatients,
      activeTreatmentPlans,
      upcomingCheckups,
      alerts,
      adherenceRate,
      medicationIntakesPending,
      treatmentSuccess: treatmentSuccessRate,
      newPatientsThisMonth: newPatientsThisPeriod,
    };
  } catch (error) {
    console.error("Error fetching analytics summary:", error);
    return {
      totalPatients: 0,
      activeTreatmentPlans: 0,
      upcomingCheckups: 0,
      alerts: 0,
      adherenceRate: 0,
      medicationIntakesPending: 0,
      treatmentSuccess: 0,
      newPatientsThisMonth: 0,
    };
  }
}

// Fetch patients by barangay
export async function fetchPatientsByBarangay(
  filter: FilterState
): Promise<BarangayDistribution[]> {
  try {
    console.log(
      "[Dashboard Service] fetchPatientsByBarangay - Called with filter:",
      JSON.stringify(filter, null, 2)
    );
    console.log(
      "[Dashboard Service] fetchPatientsByBarangay - Received filter.barangay value:",
      filter.barangay
    );

    const { startDate, endDate } = filter;
    let startDateFilter: Date | null = null;
    let endDateFilter: Date | null = null;

    if (startDate) {
      startDateFilter = startOfDay(new Date(startDate));
    }
    if (endDate) {
      endDateFilter = endOfDay(new Date(endDate));
    }

    // Query USERS collection directly, filtering for patients
    let usersQuery = query(
      collection(db, COLLECTIONS.USERS),
      where("user_type", "==", "patient")
    );

    if (startDateFilter && endDateFilter) {
      // Filter users (who are patients) created within the date range
      usersQuery = query(
        collection(db, COLLECTIONS.USERS),
        where("user_type", "==", "patient"),
        where("created_at", ">=", startDateFilter), // Applying date filter to users.created_at
        where("created_at", "<=", endDateFilter)
      );
    }
    // Note: filter.patientType cannot be applied here as patient_type is in the 'patients' collection.

    const usersSnapshot = await getDocs(usersQuery);
    console.log(
      "[Dashboard Service] Users (type: patient) found for barangay distribution:",
      !usersSnapshot.empty,
      "count:",
      usersSnapshot.size
    );

    if (!usersSnapshot.empty) {
      const barangayCounts = new Map<string, number>();

      usersSnapshot.docs.forEach((userDoc) => {
        const userData = userDoc.data() as { barangay?: string };
        const barangayName =
          userData.barangay && userData.barangay.trim() !== ""
            ? userData.barangay.trim()
            : "Unknown";
        barangayCounts.set(
          barangayName,
          (barangayCounts.get(barangayName) || 0) + 1
        );
      });

      console.log(
        "[Dashboard Service] fetchPatientsByBarangay - Barangay counts BEFORE specific filter (from USERS collection):",
        JSON.stringify(Object.fromEntries(barangayCounts), null, 2)
      );

      if (filter.barangay && filter.barangay !== "all") {
        const filteredCount = barangayCounts.get(filter.barangay) || 0;
        console.log(
          `[Dashboard Service] fetchPatientsByBarangay - Filtering for specific barangay: "${filter.barangay}", found count: ${filteredCount}`
        );
        barangayCounts.clear();
        if (filteredCount > 0) {
          barangayCounts.set(filter.barangay, filteredCount);
        }
      }
      console.log(
        "[Dashboard Service] fetchPatientsByBarangay - Barangay counts AFTER specific filter (from USERS collection):",
        JSON.stringify(Object.fromEntries(barangayCounts), null, 2)
      );

      const barangayData: BarangayDistribution[] = Array.from(
        barangayCounts.entries()
      )
        .map(([barangay, count], index) => ({
          barangay: barangay,
          count: count,
          color: getRegionColor(index), // Reusing getRegionColor for consistent coloring
        }))
        .sort((a, b) => b.count - a.count); // Sort by count descending

      console.log(
        "[Dashboard Service] fetchPatientsByBarangay - Final barangayData to be returned (from USERS collection):",
        JSON.stringify(barangayData, null, 2)
      );
      return barangayData;
    }

    console.log(
      "[Dashboard Service] fetchPatientsByBarangay - No users (type: patient) found from snapshot, returning empty array."
    );
    return [];
  } catch (error) {
    console.error(
      "[Dashboard Service] fetchPatientsByBarangay - Error (querying USERS collection):",
      error
    );
    return [];
  }
}

// Fetch treatment phase distribution
export async function fetchTreatmentPhaseDistribution(
  filter: FilterState
): Promise<TreatmentPhaseDistribution[]> {
  try {
    console.log(
      "[Dashboard Service] Fetching treatment phase distribution with filter:",
      filter
    );

    const { startDate, endDate, treatmentPhase } = filter;
    let startDateFilter: Date | null = null;
    let endDateFilter: Date | null = null;

    if (startDate) {
      startDateFilter = startOfDay(new Date(startDate));
    }
    if (endDate) {
      endDateFilter = endOfDay(new Date(endDate));
    }

    // Build treatment plans query with date filter if provided
    let treatmentPlansQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("status", "==", "Ongoing")
    );

    if (startDateFilter && endDateFilter) {
      treatmentPlansQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PLAN),
        where("status", "==", "Ongoing"),
        where("start_date", ">=", startDateFilter),
        where("start_date", "<=", endDateFilter)
      );
    }

    const treatmentPlansSnapshot = await getDocs(treatmentPlansQuery);

    // Map to track counts by phase
    const phaseMap = new Map<string, number>();

    // For each treatment plan, get the current phase
    for (const planDoc of treatmentPlansSnapshot.docs) {
      const planId = planDoc.id;
      const phasesQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PHASES),
        where(
          "treatment_plan_ref",
          "==",
          doc(db, COLLECTIONS.TREATMENT_PLAN, planId)
        ),
        where("treatment_status", "==", "Ongoing")
      );
      const phasesSnapshot = await getDocs(phasesQuery);

      if (!phasesSnapshot.empty) {
        const phaseData = phasesSnapshot.docs[0].data();
        const phaseName = phaseData.phase_name || "Unknown";

        // Apply treatment phase filter
        if (
          treatmentPhase &&
          treatmentPhase !== "all" &&
          phaseName !== treatmentPhase
        ) {
          continue;
        }

        phaseMap.set(phaseName, (phaseMap.get(phaseName) || 0) + 1);
      }
    }

    // Convert to array
    const phaseColors: { [key: string]: string } = {
      Intensive: "#FF6384",
      Continuation: "#36A2EB",
      Completed: "#4BC0C0",
      Pending: "#9966FF",
      Unknown: "#C9CBCF",
    };

    const phaseData: TreatmentPhaseDistribution[] = Array.from(
      phaseMap.entries()
    ).map(([phase, count]) => ({
      phase,
      count,
      color: phaseColors[phase] || "#FFCE56",
    }));

    console.log(
      "[Dashboard Service] Treatment phase distribution result:",
      phaseData
    );
    return phaseData;
  } catch (error) {
    console.error("Error fetching treatment phase distribution:", error);
    return [];
  }
}

// Fetch adherence trend
export async function fetchAdherenceTrend(
  filter: FilterState
): Promise<AdherenceTrend[]> {
  try {
    console.log(
      "[Dashboard Service] Fetching adherence trend with filter:",
      filter
    );
    const { startDate, endDate } = filter;

    // Default to last 7 days if no specific date range is provided by the filter for this trend
    const trendStartDate = startDate
      ? startOfDay(new Date(startDate))
      : startOfDay(subDays(new Date(), 6));
    const trendEndDate = endDate
      ? endOfDay(new Date(endDate))
      : endOfDay(new Date());

    const medicationIntakesQuery = query(
      collection(db, COLLECTIONS.MEDICATION_INTAKES),
      where("intake_time", ">=", trendStartDate),
      where("intake_time", "<=", trendEndDate),
      orderBy("intake_time", "asc")
    );

    const intakesSnapshot = await getDocs(medicationIntakesQuery);
    console.log(
      "[Dashboard Service] Medication intakes for adherence trend found:",
      !intakesSnapshot.empty,
      "count:",
      intakesSnapshot.size
    );

    if (intakesSnapshot.empty) {
      console.log(
        "[Dashboard Service] No medication intakes found for the period, returning empty adherence trend."
      );
      return [];
    }

    // Process intakes to calculate daily adherence
    const dailyAdherenceData: {
      [date: string]: { taken: number; missed: number };
    } = {};

    intakesSnapshot.docs.forEach((doc) => {
      const intake = doc.data() as {
        intake_time: Timestamp;
        adherence_status: string;
      };
      const intakeDateStr = format(intake.intake_time.toDate(), "yyyy-MM-dd");

      if (!dailyAdherenceData[intakeDateStr]) {
        dailyAdherenceData[intakeDateStr] = { taken: 0, missed: 0 };
      }

      if (intake.adherence_status === "Completed") {
        dailyAdherenceData[intakeDateStr].taken++;
      } else if (intake.adherence_status === "Missed") {
        dailyAdherenceData[intakeDateStr].missed++;
      }
    });

    const adherenceTrend: AdherenceTrend[] = Object.entries(dailyAdherenceData)
      .map(([date, counts]) => {
        const totalIntakes = counts.taken + counts.missed;
        const adherenceRate =
          totalIntakes > 0
            ? Math.round((counts.taken / totalIntakes) * 100)
            : 0;
        return {
          date,
          adherenceRate,
        };
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()); // Sort by date

    console.log(
      "[Dashboard Service] Returning adherence trend data:",
      adherenceTrend
    );
    return adherenceTrend;
  } catch (error) {
    console.error("Error fetching adherence trend:", error);
    // Return empty array or demo data in case of error
    return [];
  }
}

// Fetch age group distribution
export async function fetchAgeGroupDistribution(
  filter: FilterState
): Promise<AgeGroupDistribution[]> {
  try {
    console.log(
      "[Dashboard Service] Fetching age group distribution with filter:",
      filter
    );

    const { startDate, endDate, ageGroup, patientType, barangay } = filter;
    let startDateFilter: Date | null = null;
    let endDateFilter: Date | null = null;

    if (startDate) {
      startDateFilter = startOfDay(new Date(startDate));
    }
    if (endDate) {
      endDateFilter = endOfDay(new Date(endDate));
    }

    // Define age groups
    const ageGroups = [
      { label: "0-4", min: 0, max: 4 },
      { label: "5-14", min: 5, max: 14 },
      { label: "15-24", min: 15, max: 24 },
      { label: "25-34", min: 25, max: 34 },
      { label: "35-44", min: 35, max: 44 },
      { label: "45-54", min: 45, max: 54 },
      { label: "55-64", min: 55, max: 64 },
      { label: "65+", min: 65, max: 120 },
    ];

    // Initialize age group counts
    const ageGroupCounts: AgeGroupDistribution[] = ageGroups.map((group) => ({
      ageGroup: group.label,
      count: 0,
      color: getAgeGroupColor(group.label),
    }));

    // Build patients query with filters
    let patientsQuery = query(collection(db, COLLECTIONS.PATIENTS));

    // Add patient type filter if specified
    if (patientType && patientType !== "all") {
      patientsQuery = query(
        collection(db, COLLECTIONS.PATIENTS),
        where("patient_type", "==", patientType)
      );
    }

    // Add date filter if specified (assuming patients have created_at field)
    if (startDateFilter && endDateFilter) {
      patientsQuery = query(
        patientsQuery,
        where("created_at", ">=", startDateFilter),
        where("created_at", "<=", endDateFilter)
      );
    }

    const patientsSnapshot = await getDocs(patientsQuery);

    for (const patientDoc of patientsSnapshot.docs) {
      const patientData = patientDoc.data();

      if (patientData.user_ref) {
        const userDoc = await getDoc(patientData.user_ref);
        if (userDoc.exists()) {
          const userData = userDoc.data() as {
            birth_date?: Timestamp | string | Date;
            barangay?: string;
          };

          // Apply barangay filter
          if (
            barangay &&
            barangay !== "all" &&
            userData.barangay !== barangay
          ) {
            continue;
          }

          if (userData.birth_date) {
            let birthDate: Date;
            if (userData.birth_date instanceof Timestamp) {
              birthDate = userData.birth_date.toDate();
            } else {
              birthDate = new Date(userData.birth_date);
            }

            const age = differenceInYears(new Date(), birthDate);

            // Find the age group and increment the count
            const groupIndex = ageGroups.findIndex(
              (group) => age >= group.min && age <= group.max
            );

            if (groupIndex !== -1) {
              const currentAgeGroup = ageGroups[groupIndex].label;

              // Apply age group filter
              if (
                ageGroup &&
                ageGroup !== "all" &&
                currentAgeGroup !== ageGroup
              ) {
                continue;
              }

              ageGroupCounts[groupIndex].count++;
            }
          }
        }
      }
    }

    // Filter out age groups with zero counts
    const result = ageGroupCounts.filter((group) => group.count > 0);
    console.log("[Dashboard Service] Age group distribution result:", result);
    return result;
  } catch (error) {
    console.error("Error fetching age group distribution:", error);
    return [];
  }
}

// Fetch outcome summary
export async function fetchOutcomeSummary(
  filter: FilterState
): Promise<OutcomeSummary[]> {
  try {
    console.log(
      "[Dashboard Service] Fetching outcome summary with filter:",
      filter
    );

    const { startDate, endDate } = filter;
    let startDateFilter: Date | null = null;
    let endDateFilter: Date | null = null;

    if (startDate) {
      startDateFilter = startOfDay(new Date(startDate));
    }
    if (endDate) {
      endDateFilter = endOfDay(new Date(endDate));
    }

    // Build treatment plans query with date filter if provided
    let treatmentPlansQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("status", "in", ["Completed", "Failed", "Abandoned"])
    );

    if (startDateFilter && endDateFilter) {
      treatmentPlansQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PLAN),
        where("status", "in", ["Completed", "Failed", "Abandoned"]),
        where("updated_at", ">=", startDateFilter),
        where("updated_at", "<=", endDateFilter)
      );
    }

    const treatmentPlansSnapshot = await getDocs(treatmentPlansQuery);

    // Map to track counts by outcome
    const outcomeMap = new Map<string, number>();

    // Specify default outcomes if they don't exist in data
    outcomeMap.set("Cure", 0);
    outcomeMap.set("Completed", 0);
    outcomeMap.set("Failed", 0);
    outcomeMap.set("Abandoned", 0);
    outcomeMap.set("Death", 0);

    // Process treatment plans
    treatmentPlansSnapshot.forEach((doc) => {
      const data = doc.data();
      if (data.status) {
        outcomeMap.set(data.status, (outcomeMap.get(data.status) || 0) + 1);
      }
    });

    // Define colors for each outcome
    const outcomeColors: { [key: string]: string } = {
      Cure: "#4BC0C0", // Teal
      Completed: "#36A2EB", // Blue
      Failed: "#FF6384", // Red
      Abandoned: "#FFCE56", // Yellow
      Death: "#9966FF", // Purple
      Unknown: "#C9CBCF", // Grey
    };

    // Convert to array
    const outcomeData: OutcomeSummary[] = Array.from(outcomeMap.entries())
      .filter(([outcome, count]) => count > 0) // Only include outcomes with values
      .map(([outcome, count]) => ({
        outcome,
        count,
        color: outcomeColors[outcome] || "#C9CBCF",
      }));

    console.log("[Dashboard Service] Outcome summary result:", outcomeData);
    return outcomeData;
  } catch (error) {
    console.error("Error fetching outcome summary:", error);
    return [];
  }
}

// Fetch recent activities
export async function fetchRecentActivities(
  filter: FilterState
): Promise<RecentActivity[]> {
  try {
    console.log(
      "[Dashboard Service] Fetching recent activities with filter:",
      filter
    );
    const { startDate, endDate, searchTerm } = filter;
    let startDateFilter: Date | null = null;
    let endDateFilter: Date | null = null;

    const hasSpecificDateFilter = startDate && endDate;

    if (startDate) {
      startDateFilter = startOfDay(new Date(startDate));
    }
    if (endDate) {
      endDateFilter = endOfDay(new Date(endDate));
    }

    let patientTimelineQuery = collection(db, COLLECTIONS.PATIENT_TIMELINE);
    let orderedQuery;

    if (hasSpecificDateFilter && startDateFilter && endDateFilter) {
      console.log(
        "[Dashboard Service] Applying specific date range to recent activities query."
      );
      orderedQuery = query(
        patientTimelineQuery,
        where("created_at", ">=", startDateFilter),
        where("created_at", "<=", endDateFilter),
        orderBy("created_at", "desc")
        // No limit when specific date range is applied, to allow full text search on that range
      );
    } else {
      console.log(
        "[Dashboard Service] No specific date range; limiting recent activities query."
      );
      orderedQuery = query(
        patientTimelineQuery,
        orderBy("created_at", "desc"),
        limit(50) // Increased limit for broader search on recent items without specific dates
      );
    }

    const timelineSnapshot = await getDocs(orderedQuery);
    console.log(
      "[Dashboard Service] Recent activities snapshot size:",
      timelineSnapshot.size
    );

    if (timelineSnapshot.empty) {
      return [];
    }

    const activitiesPromises = timelineSnapshot.docs.map(
      async (docSnapshot) => {
        const activityData = docSnapshot.data() as {
          info: string;
          created_at: Timestamp;
          patient_ref?: DocumentReference | string; // Allow string for robustness
          tb_code?: string;
        };

        let patientName = "Unknown Patient";
        let tbCode = activityData.tb_code || "N/A";

        if (activityData.patient_ref) {
          try {
            let patientRef: DocumentReference;
            if (typeof activityData.patient_ref === "string") {
              // Construct DocumentReference if it's a string ID path
              // Assuming patient_ref string is a full path or just ID for PATIENTS collection
              if (activityData.patient_ref.includes("/")) {
                // Full path
                // Firestore's getDoc can technically handle string paths but it's better to be explicit with doc()
                // However, to ensure it's a DocumentReference object for type consistency downstream:
                // This part might need adjustment if the string isn't a full path like "patients/patientId"
                // For now, let's assume getDoc handles it, or adjust if direct ID is stored.
                // A more robust way if only ID is stored: doc(db, COLLECTIONS.PATIENTS, activityData.patient_ref)
                // Given the error, it's safer to ensure it's a DocumentReference object.
                // If activityData.patient_ref is just an ID:
                patientRef = doc(
                  db,
                  COLLECTIONS.PATIENTS,
                  activityData.patient_ref
                );
              } else {
                // Assuming it's an ID for PATIENTS collection
                patientRef = doc(
                  db,
                  COLLECTIONS.PATIENTS,
                  activityData.patient_ref
                );
              }
            } else {
              patientRef = activityData.patient_ref; // It's already a DocumentReference
            }

            const patientDocSnap = await getDoc(patientRef);
            if (patientDocSnap.exists()) {
              const patientDataFromPatientsCollection =
                patientDocSnap.data() as {
                  user_ref?: DocumentReference | string; // Allow string for robustness
                  tb_code?: string;
                };
              tbCode = patientDataFromPatientsCollection.tb_code || tbCode;
              if (patientDataFromPatientsCollection.user_ref) {
                let userRef: DocumentReference;
                if (
                  typeof patientDataFromPatientsCollection.user_ref === "string"
                ) {
                  // Construct DocumentReference if it's a string ID path
                  // Assuming user_ref string is a full path or just ID for USERS collection
                  if (
                    patientDataFromPatientsCollection.user_ref.includes("/")
                  ) {
                    // Full path
                    // Same consideration as above for getDoc with string paths.
                    // If just an ID:
                    userRef = doc(
                      db,
                      COLLECTIONS.USERS,
                      patientDataFromPatientsCollection.user_ref
                    );
                  } else {
                    // Assuming it's an ID for USERS collection
                    userRef = doc(
                      db,
                      COLLECTIONS.USERS,
                      patientDataFromPatientsCollection.user_ref
                    );
                  }
                } else {
                  userRef = patientDataFromPatientsCollection.user_ref; // It's already a DocumentReference
                }

                const userDocSnap = await getDoc(userRef);
                if (userDocSnap.exists()) {
                  // Assuming user document in 'users' collection has first_name and last_name
                  const userDataFromUsersCollection = userDocSnap.data() as {
                    first_name?: string;
                    last_name?: string;
                  };
                  patientName =
                    `${userDataFromUsersCollection.first_name || ""} ${
                      userDataFromUsersCollection.last_name || ""
                    }`.trim() || "Unknown Patient";
                }
              }
            }
          } catch (e) {
            console.error(
              "Error fetching patient/user details for activity:",
              docSnapshot.id,
              e
            );
          }
        }

        return {
          id: docSnapshot.id,
          patientName: patientName,
          tbCode: tbCode,
          activity: activityData.info,
          date: activityData.created_at.toDate(),
          // status might not be directly available in patient_timeline, needs definition
          status: "completed", // Placeholder, adjust as per actual data model for activity status
        };
      }
    );

    const activities = await Promise.all(activitiesPromises);

    // Further filter by searchTerm on patientName, tbCode, or activity info if searchTerm is present
    if (searchTerm && searchTerm.trim() !== "") {
      const lowerSearchTerm = searchTerm.toLowerCase().trim();
      console.log(
        "[Dashboard Service] Applying client-side searchTerm filter to activities:",
        lowerSearchTerm
      );
      return activities.filter(
        (activity) =>
          activity.patientName.toLowerCase().includes(lowerSearchTerm) ||
          activity.tbCode.toLowerCase().includes(lowerSearchTerm) ||
          activity.activity.toLowerCase().includes(lowerSearchTerm) // Ensure 'activity.activity' holds the timeline info
      );
    }

    return activities;
  } catch (error) {
    console.error("Error fetching recent activities:", error);
    return [];
  }
}

// Check workflow status
export async function checkWorkflowStatus() {
  try {
    // Check if there are any patients
    const patientsQuery = query(
      collection(db, COLLECTIONS.USERS),
      where("user_type", "==", "patient")
    );
    const patientsSnapshot = await getDocs(patientsQuery);
    const hasPatients = !patientsSnapshot.empty;

    // Check if there are any screenings
    const screeningsSnapshot = await getDocs(
      collection(db, COLLECTIONS.SCREENING)
    );
    const hasScreenings = !screeningsSnapshot.empty;

    // Check if there are any treatment plans
    const plansSnapshot = await getDocs(
      collection(db, COLLECTIONS.TREATMENT_PLAN)
    );
    const hasTreatmentPlans = !plansSnapshot.empty;

    // Check if there are any medication intakes
    const intakesSnapshot = await getDocs(
      collection(db, COLLECTIONS.MEDICATION_INTAKES)
    );
    const hasMedicationIntakes = !intakesSnapshot.empty;

    // Check if there are any monthly checkups
    const checkupsSnapshot = await getDocs(
      collection(db, COLLECTIONS.MONTHLY_CHECKUP)
    );
    const hasMonthlyCheckups = !checkupsSnapshot.empty;

    return {
      hasPatients,
      hasScreenings,
      hasTreatmentPlans,
      hasMedicationIntakes,
      hasMonthlyCheckups,
    };
  } catch (error) {
    console.error("Error checking workflow status:", error);
    return {
      hasPatients: false,
      hasScreenings: false,
      hasTreatmentPlans: false,
      hasMedicationIntakes: false,
      hasMonthlyCheckups: false,
    };
  }
}

// NEW FUNCTION: Fetch list of upcoming checkups for the next N days
export async function fetchUpcomingCheckupsList(
  daysInFuture: number
): Promise<UpcomingCheckupItem[]> {
  try {
    const today = startOfDay(new Date());
    const targetEndDate = endOfDay(addDays(today, daysInFuture - 1)); // -1 because addDays is inclusive of start

    console.log(
      `[Dashboard Service] Fetching upcoming checkups list for next ${daysInFuture} days (until ${format(
        targetEndDate,
        "yyyy-MM-dd"
      )})`
    );

    const checkupsQuery = query(
      collection(db, COLLECTIONS.MONTHLY_CHECKUP),
      where("next_checkup_date", ">=", today),
      where("next_checkup_date", "<=", targetEndDate),
      orderBy("next_checkup_date", "asc")
      // where("status", "!=", "Completed") // Optional: if you have a status field
    );

    const checkupsSnapshot = await getDocs(checkupsQuery);
    if (checkupsSnapshot.empty) {
      console.log(
        "[Dashboard Service] No upcoming checkups found in the next",
        daysInFuture,
        "days."
      );
      return [];
    }

    const checkupItemsPromises = checkupsSnapshot.docs.map(async (docSnap) => {
      const checkupData = docSnap.data() as {
        patient_ref?: DocumentReference;
        tb_code?: string;
        next_checkup_date?: Timestamp;
        healthcare_worker_ref?: DocumentReference;
      };

      let patientName = "Unknown Patient";
      let patientId = "N/A";
      let tbCode = checkupData.tb_code || "N/A";
      // let healthcareWorkerName = "N/A"; // Initialize if you plan to fetch it

      if (checkupData.patient_ref instanceof DocumentReference) {
        patientId = checkupData.patient_ref.id;
        try {
          const patientUserRefSnap = await getDoc(checkupData.patient_ref);
          if (patientUserRefSnap.exists()) {
            const patientDoc = patientUserRefSnap.data();
            if (
              patientDoc &&
              patientDoc.user_ref instanceof DocumentReference
            ) {
              const userSnap = await getDoc(patientDoc.user_ref);
              if (userSnap.exists()) {
                const userData = userSnap.data() as {
                  first_name?: string;
                  last_name?: string;
                };
                patientName =
                  `${userData.first_name || ""} ${
                    userData.last_name || ""
                  }`.trim() || "Unknown Patient";
              }
            }
          }
        } catch (e) {
          console.error(
            "Error fetching patient user details for checkup:",
            docSnap.id,
            e
          );
        }
      }

      // TODO: Optionally fetch healthcare_worker_name if healthcare_worker_ref exists
      // This would be similar to how patientName is fetched: getDoc(checkupData.healthcare_worker_ref) then getDoc(hwDoc.user_ref)

      return {
        patientId,
        patientName,
        tbCode,
        checkupDate: checkupData.next_checkup_date?.toDate() || new Date(),
        // healthcareWorkerName,
      };
    });

    const results = await Promise.all(checkupItemsPromises);
    console.log("[Dashboard Service] Upcoming checkups list results:", results);
    return results;
  } catch (error) {
    console.error(
      `[Dashboard Service] Error fetching upcoming checkups list for next ${daysInFuture} days:`,
      error
    );
    return [];
  }
}

// Load all dashboard data at once
export const loadAllDashboardData = async (
  user: User | null,
  filter: FilterState
): Promise<DashboardData> => {
  console.log(
    "[Dashboard Service] Loading dashboard data with filter:",
    filter
  );

  try {
    // Fetch all data in parallel for better performance
    console.log(
      "[Dashboard Service] Fetching dashboard data from Firestore..."
    );
    const [
      analyticsSummary,
      barangayDistribution,
      treatmentPhaseDistributionData,
      adherenceTrend,
      ageGroupDistribution,
      outcomeSummary,
      recentActivities,
      workflowStatus,
      adverseReactionStats,
      medicationUsageStats,
    ] = await Promise.all([
      fetchAnalyticsSummary(filter),
      fetchPatientsByBarangay(filter),
      fetchTreatmentPhaseDistribution(filter), // Added filter parameter
      fetchAdherenceTrend(filter),
      fetchAgeGroupDistribution(filter), // Added filter parameter
      fetchOutcomeSummary(filter), // Added filter parameter
      fetchRecentActivities(filter),
      checkWorkflowStatus(),
      fetchAdverseReactionStats(),
      fetchMedicationUsageStats(),
    ]);

    // Transform treatmentPhaseDistribution from array to expected object structure
    const treatmentPhaseDistribution = {
      ongoingPhases: treatmentPhaseDistributionData || [],
      completedPhases: [], // For now, we'll put all phases in ongoingPhases since the current logic doesn't separate them
    };

    // Log the data for debugging
    console.log("[Dashboard Service] Analytics Summary:", analyticsSummary);
    console.log(
      "[Dashboard Service] Barangay Distribution:",
      barangayDistribution
    );
    console.log(
      "[Dashboard Service] Treatment Phase Distribution:",
      treatmentPhaseDistribution
    );
    console.log("[Dashboard Service] Adherence Trend:", adherenceTrend);
    console.log(
      "[Dashboard Service] Age Group Distribution:",
      ageGroupDistribution
    );
    console.log("[Dashboard Service] Outcome Summary:", outcomeSummary);
    console.log("[Dashboard Service] Recent Activities:", recentActivities);
    console.log("[Dashboard Service] Workflow Status:", workflowStatus);
    console.log(
      "[Dashboard Service] Adverse Reaction Stats:",
      adverseReactionStats
    );
    console.log(
      "[Dashboard Service] Medication Usage Stats:",
      medicationUsageStats
    );

    const result = {
      analyticsSummary,
      barangayDistribution,
      treatmentPhaseDistribution,
      adherenceTrend,
      ageGroupDistribution,
      outcomeSummary,
      recentActivities,
      workflowStatus,
    };

    console.log("[Dashboard Service] Returning final data:", result);
    return result;
  } catch (error) {
    console.error("Error loading dashboard data:", error);

    // Return empty data structure in case of error
    return {
      analyticsSummary: {
        totalPatients: 0,
        activeTreatmentPlans: 0,
        upcomingCheckups: 0,
        alerts: 0,
        adherenceRate: 0,
        medicationIntakesPending: 0,
        treatmentSuccess: 0,
        newPatientsThisMonth: 0,
      },
      barangayDistribution: [],
      treatmentPhaseDistribution: {
        ongoingPhases: [],
        completedPhases: [],
      },
      adherenceTrend: [],
      ageGroupDistribution: [],
      outcomeSummary: [],
      recentActivities: [],
      workflowStatus: {
        hasPatients: false,
        hasScreenings: false,
        hasTreatmentPlans: false,
        hasMedicationIntakes: false,
        hasMonthlyCheckups: false,
      },
    };
  }
};

// Helper function to get color for region
function getRegionColor(index: number): string {
  const colors = [
    "#36A2EB", // Blue
    "#FF6384", // Red
    "#4BC0C0", // Teal
    "#FFCE56", // Yellow
    "#9966FF", // Purple
    "#FF9F40", // Orange
    "#C9CBCF", // Grey
    "#7BC225", // Green
    "#E83F6F", // Pink
    "#2D4262", // Navy
  ];
  return colors[index % colors.length];
}

// Helper function to get color for age group
function getAgeGroupColor(ageGroup: string): string {
  const ageGroupColors: { [key: string]: string } = {
    "0-4": "#36A2EB", // Blue
    "5-14": "#FF6384", // Red
    "15-24": "#4BC0C0", // Teal
    "25-34": "#FFCE56", // Yellow
    "35-44": "#9966FF", // Purple
    "45-54": "#FF9F40", // Orange
    "55-64": "#C9CBCF", // Grey
    "65+": "#FFCE56", // Yellow
  };
  return ageGroupColors[ageGroup] || "#C9CBCF";
}

// Fetch adverse reaction statistics
export async function fetchAdverseReactionStats() {
  try {
    const reactionQuery = query(
      collection(db, COLLECTIONS.ADVERSE_REACTION)
      // orderBy("count", "desc") // Cannot order by count if aggregating client-side
    );

    const reactionsSnapshot = await getDocs(reactionQuery);

    if (!reactionsSnapshot.empty) {
      // Group by reaction type and severity client-side
      const reactionMap = new Map<
        string,
        {
          type: string;
          count: number;
          mild: number;
          moderate: number;
          severe: number;
        }
      >();

      reactionsSnapshot.docs.forEach((doc) => {
        const data = doc.data() as {
          reaction_description?: string;
          severity?: string;
        }; // Assuming these fields from generate-test-data
        const type = data.reaction_description || "Unknown Reaction";
        const severity = (data.severity || "Unknown").toLowerCase();

        if (!reactionMap.has(type)) {
          reactionMap.set(type, {
            type,
            count: 0,
            mild: 0,
            moderate: 0,
            severe: 0,
          });
        }

        const current = reactionMap.get(type)!;
        current.count++;
        if (severity === "mild") current.mild++;
        else if (severity === "moderate") current.moderate++;
        else if (severity === "severe") current.severe++;
      });

      return Array.from(reactionMap.values()).sort((a, b) => b.count - a.count); // Sort by count
    }

    return [];
  } catch (error) {
    console.error("Error fetching adverse reaction stats:", error);
    return [];
  }
}

// Fetch medication usage statistics
export async function fetchMedicationUsageStats() {
  try {
    // This function needs significant rework to calculate stats from MEDICATION_INTAKES and TREATMENT_PLAN
    // The original "medication_usage_stats" collection is not generated.
    // For now, returning empty as a placeholder for the complex aggregation needed.
    console.warn(
      "[Dashboard Service] fetchMedicationUsageStats: Needs rework to calculate from raw data. Currently returning empty."
    );
    return [];

    /* 
    // Example of what would need to be done (conceptual)
    const medicationIntakesQuery = query(collection(db, COLLECTIONS.MEDICATION_INTAKES));
    const intakesSnapshot = await getDocs(medicationIntakesQuery);
    
    const treatmentPlansQuery = query(collection(db, COLLECTIONS.TREATMENT_PLAN));
    const plansSnapshot = await getDocs(treatmentPlansQuery);

    // Aggregate data here...
    const medicationMap = new Map(); 
    // ... logic to count prescriptions (from plans), adherence (from intakes), etc. ...

    return Array.from(medicationMap.values());
    */
  } catch (error) {
    console.error("Error fetching medication usage stats:", error);
    return [];
  }
}
