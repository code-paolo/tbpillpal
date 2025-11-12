import {
  doc,
  collection,
  addDoc,
  getDoc,
  getDocs,
  updateDoc,
  query,
  where,
  orderBy,
  Timestamp,
  serverTimestamp,
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  PatientMonitoring,
  RiskLevel,
  RiskFactor,
  Intervention,
  MonitoringAlert,
  RiskFactorCategory,
} from "../types/patient-monitoring-types";

const MONITORING_COLLECTION = "patient_monitoring";

/**
 * Create a new patient monitoring record
 */
export const createPatientMonitoring = async (
  patientRef: DocumentReference,
  tbCode: string,
  riskLevel: RiskLevel,
  assessedBy: DocumentReference
): Promise<string> => {
  try {
    const monitoringData: Omit<PatientMonitoring, "id"> = {
      patient_ref: patientRef,
      tb_code: tbCode,
      current_risk_level: riskLevel,
      risk_factors: [],
      interventions: [],
      alerts: [],
      last_assessed_at: Timestamp.now(),
      assessed_by: assessedBy,
      created_at: Timestamp.now(),
      updated_at: Timestamp.now(),
    };

    const docRef = await addDoc(
      collection(db, MONITORING_COLLECTION),
      monitoringData
    );
    return docRef.id;
  } catch (error) {
    console.error("Error creating patient monitoring record:", error);
    throw error;
  }
};

/**
 * Get a patient monitoring record by ID
 */
export const getPatientMonitoringById = async (
  monitoringId: string
): Promise<PatientMonitoring | null> => {
  try {
    const docRef = doc(db, MONITORING_COLLECTION, monitoringId);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      return { id: docSnap.id, ...docSnap.data() } as PatientMonitoring;
    }
    return null;
  } catch (error) {
    console.error("Error getting patient monitoring record:", error);
    throw error;
  }
};

/**
 * Get a patient monitoring record by TB code
 */
export const getPatientMonitoringByTbCode = async (
  tbCode: string
): Promise<PatientMonitoring | null> => {
  try {
    const q = query(
      collection(db, MONITORING_COLLECTION),
      where("tb_code", "==", tbCode),
      orderBy("created_at", "desc")
    );
    const querySnapshot = await getDocs(q);

    if (!querySnapshot.empty) {
      const doc = querySnapshot.docs[0];
      return { id: doc.id, ...doc.data() } as PatientMonitoring;
    }
    return null;
  } catch (error) {
    console.error("Error getting patient monitoring by TB code:", error);
    throw error;
  }
};

/**
 * Get all high-risk patients
 */
export const getHighRiskPatients = async (): Promise<PatientMonitoring[]> => {
  try {
    const q = query(
      collection(db, MONITORING_COLLECTION),
      where("current_risk_level", "in", ["high", "critical"]),
      orderBy("last_assessed_at", "desc")
    );
    const querySnapshot = await getDocs(q);

    return querySnapshot.docs.map(
      (doc) => ({ id: doc.id, ...doc.data() } as PatientMonitoring)
    );
  } catch (error) {
    console.error("Error getting high-risk patients:", error);
    throw error;
  }
};

/**
 * Update a patient's risk level
 */
export const updatePatientRiskLevel = async (
  monitoringId: string,
  newRiskLevel: RiskLevel,
  assessedBy: DocumentReference
): Promise<void> => {
  try {
    const monitoringRef = doc(db, MONITORING_COLLECTION, monitoringId);
    const monitoringSnap = await getDoc(monitoringRef);

    if (monitoringSnap.exists()) {
      const data = monitoringSnap.data();
      const currentRiskLevel = data.current_risk_level;

      // Only update if risk level changed
      if (currentRiskLevel !== newRiskLevel) {
        await updateDoc(monitoringRef, {
          previous_risk_level: currentRiskLevel,
          current_risk_level: newRiskLevel,
          risk_changed_at: Timestamp.now(),
          last_assessed_at: Timestamp.now(),
          assessed_by: assessedBy,
          updated_at: serverTimestamp(),
        });
      } else {
        // Just update assessment timestamp
        await updateDoc(monitoringRef, {
          last_assessed_at: Timestamp.now(),
          assessed_by: assessedBy,
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    console.error("Error updating patient risk level:", error);
    throw error;
  }
};

/**
 * Add a risk factor to a patient's monitoring record
 */
export const addRiskFactor = async (
  monitoringId: string,
  riskFactor: Omit<RiskFactor, "detected_at">
): Promise<void> => {
  try {
    const monitoringRef = doc(db, MONITORING_COLLECTION, monitoringId);
    const monitoringSnap = await getDoc(monitoringRef);

    if (monitoringSnap.exists()) {
      const data = monitoringSnap.data();
      const riskFactors = data.risk_factors || [];

      riskFactors.push({
        ...riskFactor,
        detected_at: Timestamp.now(),
      });

      await updateDoc(monitoringRef, {
        risk_factors: riskFactors,
        updated_at: serverTimestamp(),
      });
    }
  } catch (error) {
    console.error("Error adding risk factor:", error);
    throw error;
  }
};

/**
 * Resolve a risk factor
 */
export const resolveRiskFactor = async (
  monitoringId: string,
  index: number,
  notes?: string
): Promise<void> => {
  try {
    const monitoringRef = doc(db, MONITORING_COLLECTION, monitoringId);
    const monitoringSnap = await getDoc(monitoringRef);

    if (monitoringSnap.exists()) {
      const data = monitoringSnap.data();
      const riskFactors = [...data.risk_factors];

      if (riskFactors[index]) {
        riskFactors[index] = {
          ...riskFactors[index],
          resolved: true,
          resolved_at: Timestamp.now(),
          notes: notes || riskFactors[index].notes,
        };

        await updateDoc(monitoringRef, {
          risk_factors: riskFactors,
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    console.error("Error resolving risk factor:", error);
    throw error;
  }
};

/**
 * Add an intervention to a patient's monitoring record
 */
export const addIntervention = async (
  monitoringId: string,
  intervention: Omit<Intervention, "planned_date">
): Promise<void> => {
  try {
    const monitoringRef = doc(db, MONITORING_COLLECTION, monitoringId);
    const monitoringSnap = await getDoc(monitoringRef);

    if (monitoringSnap.exists()) {
      const data = monitoringSnap.data();
      const interventions = data.interventions || [];

      interventions.push({
        ...intervention,
        planned_date: Timestamp.now(),
      });

      await updateDoc(monitoringRef, {
        interventions: interventions,
        updated_at: serverTimestamp(),
      });
    }
  } catch (error) {
    console.error("Error adding intervention:", error);
    throw error;
  }
};

/**
 * Update an intervention status
 */
export const updateInterventionStatus = async (
  monitoringId: string,
  index: number,
  status: Intervention["status"],
  outcome?: string,
  notes?: string
): Promise<void> => {
  try {
    const monitoringRef = doc(db, MONITORING_COLLECTION, monitoringId);
    const monitoringSnap = await getDoc(monitoringRef);

    if (monitoringSnap.exists()) {
      const data = monitoringSnap.data();
      const interventions = [...data.interventions];

      if (interventions[index]) {
        interventions[index] = {
          ...interventions[index],
          status,
          actual_date:
            status === "completed"
              ? Timestamp.now()
              : interventions[index].actual_date,
          outcome: outcome || interventions[index].outcome,
          notes: notes || interventions[index].notes,
        };

        await updateDoc(monitoringRef, {
          interventions: interventions,
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    console.error("Error updating intervention status:", error);
    throw error;
  }
};

/**
 * Add an alert to a patient's monitoring record
 */
export const addAlert = async (
  monitoringId: string,
  alert: Omit<MonitoringAlert, "created_at" | "status">
): Promise<void> => {
  try {
    const monitoringRef = doc(db, MONITORING_COLLECTION, monitoringId);
    const monitoringSnap = await getDoc(monitoringRef);

    if (monitoringSnap.exists()) {
      const data = monitoringSnap.data();
      const alerts = data.alerts || [];

      alerts.push({
        ...alert,
        status: "active",
        created_at: Timestamp.now(),
      });

      await updateDoc(monitoringRef, {
        alerts: alerts,
        updated_at: serverTimestamp(),
      });
    }
  } catch (error) {
    console.error("Error adding alert:", error);
    throw error;
  }
};

/**
 * Update an alert status
 */
export const updateAlertStatus = async (
  monitoringId: string,
  index: number,
  status: MonitoringAlert["status"],
  userRef?: DocumentReference
): Promise<void> => {
  try {
    const monitoringRef = doc(db, MONITORING_COLLECTION, monitoringId);
    const monitoringSnap = await getDoc(monitoringRef);

    if (monitoringSnap.exists()) {
      const data = monitoringSnap.data();
      const alerts = [...data.alerts];

      if (alerts[index]) {
        const now = Timestamp.now();
        const updates: Partial<MonitoringAlert> = {
          status,
        };

        if (status === "acknowledged") {
          updates.acknowledged_at = now;
          updates.acknowledged_by = userRef;
        } else if (status === "resolved") {
          updates.resolved_at = now;
          updates.resolved_by = userRef;
        }

        alerts[index] = {
          ...alerts[index],
          ...updates,
        };

        await updateDoc(monitoringRef, {
          alerts: alerts,
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    console.error("Error updating alert status:", error);
    throw error;
  }
};

/**
 * Calculate risk level based on risk factors
 */
export const calculateRiskLevel = (riskFactors: RiskFactor[]): RiskLevel => {
  if (!riskFactors || riskFactors.length === 0) {
    return "low";
  }

  // Filter to only include unresolved risk factors
  const activeRiskFactors = riskFactors.filter((factor) => !factor.resolved);

  if (activeRiskFactors.length === 0) {
    return "low";
  }

  // Calculate total severity
  const totalSeverity = activeRiskFactors.reduce(
    (sum, factor) => sum + factor.severity,
    0
  );
  // Calculate maximum severity
  const maxSeverity = Math.max(
    ...activeRiskFactors.map((factor) => factor.severity)
  );

  // Check if there are critical combinations
  const hasAdherenceIssues = activeRiskFactors.some(
    (f) => f.category === "medication_adherence" && f.severity >= 7
  );

  const hasSymptomWorsen = activeRiskFactors.some(
    (f) => f.category === "symptoms" && f.severity >= 8
  );

  const hasBadLabResults = activeRiskFactors.some(
    (f) => f.category === "lab_results" && f.severity >= 7
  );

  // Critical conditions
  if (
    maxSeverity >= 9 ||
    totalSeverity >= 25 ||
    (hasAdherenceIssues && (hasSymptomWorsen || hasBadLabResults))
  ) {
    return "critical";
  }

  // High risk conditions
  if (
    maxSeverity >= 7 ||
    totalSeverity >= 18 ||
    hasAdherenceIssues ||
    hasSymptomWorsen
  ) {
    return "high";
  }

  // Medium risk conditions
  if (maxSeverity >= 5 || totalSeverity >= 10) {
    return "medium";
  }

  return "low";
};

/**
 * Assess patient risk based on their data
 */
export const assessPatientRisk = async (
  tbCode: string,
  assessedBy: DocumentReference
): Promise<{
  monitoringId: string;
  newRiskLevel: RiskLevel;
  newRiskFactors: RiskFactor[];
}> => {
  try {
    // Get patient data from various collections
    // This is a simplified version - in a real implementation,
    // you would fetch data from medication_intake, lab_results, etc.

    // Fetch or create patient monitoring record
    let monitoring = await getPatientMonitoringByTbCode(tbCode);

    // New risk factors detected in this assessment
    const newRiskFactors: RiskFactor[] = [];

    // For demo purposes, we're adding some sample risk factors
    // In a real implementation, you would analyze actual patient data

    // Check for sample risk factors (this would be replaced with real logic)
    if (Math.random() > 0.7) {
      newRiskFactors.push({
        category: "medication_adherence",
        description: "Missed 3 doses in past week",
        severity: 8,
        detected_at: Timestamp.now(),
        resolved: false,
      });
    }

    if (Math.random() > 0.8) {
      newRiskFactors.push({
        category: "symptoms",
        description: "Reported increased coughing with blood",
        severity: 9,
        detected_at: Timestamp.now(),
        resolved: false,
      });
    }

    if (Math.random() > 0.9) {
      newRiskFactors.push({
        category: "lab_results",
        description: "Liver function test shows elevated enzymes",
        severity: 7,
        detected_at: Timestamp.now(),
        resolved: false,
      });
    }

    let monitoringId;
    let existingRiskFactors: RiskFactor[] = [];

    // If monitoring record exists, get existing risk factors
    if (monitoring) {
      monitoringId = monitoring.id!;
      existingRiskFactors = monitoring.risk_factors || [];
    } else {
      // Get patient ref from tb_code
      const patientsQuery = query(
        collection(db, "patients"),
        where("tb_code", "==", tbCode)
      );
      const patientsSnapshot = await getDocs(patientsQuery);

      if (patientsSnapshot.empty) {
        throw new Error(`No patient found with TB code: ${tbCode}`);
      }

      const patientRef = doc(db, "patients", patientsSnapshot.docs[0].id);
      monitoringId = await createPatientMonitoring(
        patientRef,
        tbCode,
        "low",
        assessedBy
      );
    }

    // Combine existing unresolved risk factors with new ones
    const allRiskFactors = [
      ...existingRiskFactors.filter((rf) => !rf.resolved),
      ...newRiskFactors,
    ];

    // Calculate new risk level
    const newRiskLevel = calculateRiskLevel(allRiskFactors);

    // Add new risk factors to the monitoring record
    for (const riskFactor of newRiskFactors) {
      await addRiskFactor(monitoringId, riskFactor);
    }

    // Update the risk level
    await updatePatientRiskLevel(monitoringId, newRiskLevel, assessedBy);

    return {
      monitoringId,
      newRiskLevel,
      newRiskFactors,
    };
  } catch (error) {
    console.error("Error assessing patient risk:", error);
    throw error;
  }
};
