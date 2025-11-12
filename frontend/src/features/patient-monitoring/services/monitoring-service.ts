import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp,
  Timestamp,
  DocumentReference,
} from "firebase/firestore";
import {
  MonitoringAlert,
  PatientRiskAssessment,
  InterventionRecord,
  MonitoringDashboardData,
  MonitoringFilters,
  MonitoringPatientSummary,
  RiskLevel,
  MonitoringStatus,
  InterventionType,
  MonitoringStatistics,
  AlertStatus,
  convertTimestampToDate,
} from "../patient-monitoring-types";
import { differenceInDays } from "date-fns";

class MonitoringService {
  /**
   * Get dashboard data for patient monitoring
   */
  async getDashboardData(
    filters?: MonitoringFilters
  ): Promise<MonitoringDashboardData> {
    try {
      // Fetch all components in parallel
      const [stats, highPriorityPatients, recentAlerts, upcomingInterventions] =
        await Promise.all([
          this.getMonitoringStatistics(),
          this.getHighPriorityPatients(filters),
          this.getRecentAlerts(filters),
          this.getUpcomingInterventions(filters),
        ]);

      return {
        stats,
        high_priority_patients: highPriorityPatients,
        recent_alerts: recentAlerts,
        upcoming_interventions: upcomingInterventions,
      };
    } catch (error) {
      console.error("Error fetching monitoring dashboard data:", error);
      throw error;
    }
  }

  /**
   * Get monitoring statistics
   */
  async getMonitoringStatistics(): Promise<MonitoringStatistics> {
    try {
      // Initialize stats object
      const stats: MonitoringStatistics = {
        total_patients: 0,
        patients_by_risk: {
          low: 0,
          medium: 0,
          high: 0,
          critical: 0,
        },
        patients_by_status: {
          stable: 0,
          needs_attention: 0,
          critical: 0,
          lost_to_followup: 0,
          non_adherent: 0,
          adverse_reaction: 0,
          delayed_conversion: 0,
          treatment_failure_risk: 0,
        },
        open_alerts: 0,
        pending_interventions: 0,
        resolved_cases_this_month: 0,
        escalated_cases_this_month: 0,
      };

      // Get total patients with active treatment plans
      const treatmentPlansQuery = query(
        collection(db, "treatment_plan"),
        where("status", "==", "Ongoing")
      );
      const treatmentPlansSnapshot = await getDocs(treatmentPlansQuery);
      stats.total_patients = treatmentPlansSnapshot.size;

      // Get risk assessments for all patients
      const riskAssessmentsQuery = query(
        collection(db, "patient_risk_assessments"),
        orderBy("latest_assessment_date", "desc")
      );
      const riskAssessmentsSnapshot = await getDocs(riskAssessmentsQuery);

      // Process risk assessments
      const processedTbCodes = new Set<string>();
      riskAssessmentsSnapshot.forEach((doc) => {
        const assessment = doc.data() as PatientRiskAssessment;
        // Only count each patient once (most recent assessment)
        if (!processedTbCodes.has(assessment.tb_code)) {
          processedTbCodes.add(assessment.tb_code);

          // Count by risk level
          stats.patients_by_risk[assessment.risk_level as RiskLevel]++;

          // Count by monitoring status
          stats.patients_by_status[assessment.monitoring_status]++;
        }
      });

      // Count open alerts
      const openAlertsQuery = query(
        collection(db, "monitoring_alerts"),
        where("status", "in", ["open", "in_progress"])
      );
      const openAlertsSnapshot = await getDocs(openAlertsQuery);
      stats.open_alerts = openAlertsSnapshot.size;

      // Count pending interventions
      const pendingInterventionsQuery = query(
        collection(db, "interventions"),
        where("status", "in", ["planned", "in_progress"])
      );
      const pendingInterventionsSnapshot = await getDocs(
        pendingInterventionsQuery
      );
      stats.pending_interventions = pendingInterventionsSnapshot.size;

      // Get monthly resolved and escalated cases
      const currentMonth = new Date();
      currentMonth.setDate(1); // First day of current month
      currentMonth.setHours(0, 0, 0, 0);

      // Resolved cases this month
      const resolvedCasesQuery = query(
        collection(db, "monitoring_alerts"),
        where("resolved_at", ">=", currentMonth),
        where("status", "==", "resolved")
      );
      const resolvedCasesSnapshot = await getDocs(resolvedCasesQuery);
      stats.resolved_cases_this_month = resolvedCasesSnapshot.size;

      // Escalated cases this month
      const escalatedCasesQuery = query(
        collection(db, "monitoring_alerts"),
        where("updated_at", ">=", currentMonth),
        where("status", "==", "escalated")
      );
      const escalatedCasesSnapshot = await getDocs(escalatedCasesQuery);
      stats.escalated_cases_this_month = escalatedCasesSnapshot.size;

      return stats;
    } catch (error) {
      console.error("Error fetching monitoring statistics:", error);
      throw error;
    }
  }

  /**
   * Get high priority patients
   */
  async getHighPriorityPatients(
    filters?: MonitoringFilters
  ): Promise<MonitoringPatientSummary[]> {
    try {
      // Start with a query for risk assessments with high or critical risk
      let riskQuery = query(
        collection(db, "patient_risk_assessments"),
        where("risk_level", "in", ["high", "critical"]),
        orderBy("latest_assessment_date", "desc")
      );

      // Apply additional filters if provided
      if (filters?.risk_level && filters.risk_level.length > 0) {
        riskQuery = query(
          collection(db, "patient_risk_assessments"),
          where("risk_level", "in", filters.risk_level),
          orderBy("latest_assessment_date", "desc")
        );
      }

      if (filters?.monitoring_status && filters.monitoring_status.length > 0) {
        riskQuery = query(
          collection(db, "patient_risk_assessments"),
          where("monitoring_status", "in", filters.monitoring_status),
          orderBy("latest_assessment_date", "desc")
        );
      }

      const riskSnapshot = await getDocs(riskQuery);

      // Process risk assessments to get high priority patients
      const priorityPatients: MonitoringPatientSummary[] = [];
      const processedTbCodes = new Set<string>();

      for (const doc of riskSnapshot.docs) {
        const assessment = doc.data() as PatientRiskAssessment;

        // Only include each patient once (most recent assessment)
        if (!processedTbCodes.has(assessment.tb_code)) {
          processedTbCodes.add(assessment.tb_code);

          // Get patient details from the patient reference
          const patientDoc = await getDoc(assessment.patient_ref);
          if (patientDoc.exists()) {
            const patientData = patientDoc.data();

            // Get user details from user reference
            const userDoc = await getDoc(patientData.user_ref);
            const userData = userDoc.exists() ? userDoc.data() : null;

            // Calculate age from birth date
            const birthDate =
              userData?.birth_date instanceof Timestamp
                ? userData.birth_date.toDate()
                : userData?.birth_date || new Date();
            const age = new Date().getFullYear() - birthDate.getFullYear();

            // Get treatment progress data
            const progressQuery = query(
              collection(db, "treatment_progress"),
              where("tb_code", "==", assessment.tb_code),
              limit(1)
            );
            const progressSnapshot = await getDocs(progressQuery);
            const progressData = progressSnapshot.empty
              ? null
              : progressSnapshot.docs[0].data();

            // Get count of open alerts
            const alertsQuery = query(
              collection(db, "monitoring_alerts"),
              where("tb_code", "==", assessment.tb_code),
              where("status", "in", ["open", "in_progress"])
            );
            const alertsSnapshot = await getDocs(alertsQuery);

            // Get count of active interventions
            const interventionsQuery = query(
              collection(db, "interventions"),
              where("tb_code", "==", assessment.tb_code),
              where("status", "in", ["planned", "in_progress"])
            );
            const interventionsSnapshot = await getDocs(interventionsQuery);

            // Get last checkup date
            const checkupsQuery = query(
              collection(db, "monthly_checkup"),
              where("tb_code", "==", assessment.tb_code),
              orderBy("checkup_date", "desc"),
              limit(1)
            );
            const checkupsSnapshot = await getDocs(checkupsQuery);
            const lastCheckup = checkupsSnapshot.empty
              ? null
              : checkupsSnapshot.docs[0].data();
            const lastCheckupDate = lastCheckup?.checkup_date?.toDate();
            const daysSinceLastCheckup = lastCheckupDate
              ? differenceInDays(new Date(), lastCheckupDate)
              : undefined;

            priorityPatients.push({
              id: patientDoc.id,
              tb_code: assessment.tb_code,
              patient_name: userData
                ? `${userData.first_name || ""} ${userData.last_name || ""}`
                : "Unknown Patient",
              age,
              gender: userData?.sex || "unknown",
              risk_level: assessment.risk_level,
              monitoring_status: assessment.monitoring_status,
              treatment_phase: progressData?.current_phase || "Unknown",
              days_remaining: progressData?.days_remaining || 0,
              adherence_rate: progressData?.adherence_rate || 0,
              last_checkup_date: lastCheckup?.checkup_date || null,
              days_since_last_checkup: daysSinceLastCheckup,
              open_alerts: alertsSnapshot.size,
              active_interventions: interventionsSnapshot.size,
            });
          }
        }

        // Limit to 10 high priority patients for performance
        if (priorityPatients.length >= 10) break;
      }

      return priorityPatients;
    } catch (error) {
      console.error("Error fetching high priority patients:", error);
      throw error;
    }
  }

  /**
   * Get recent alerts
   */
  async getRecentAlerts(
    filters?: MonitoringFilters
  ): Promise<MonitoringAlert[]> {
    try {
      let alertsQuery = query(
        collection(db, "monitoring_alerts"),
        orderBy("created_at", "desc"),
        limit(10)
      );

      if (filters?.risk_level && filters.risk_level.length > 0) {
        alertsQuery = query(
          collection(db, "monitoring_alerts"),
          where("risk_level", "in", filters.risk_level),
          orderBy("created_at", "desc"),
          limit(10)
        );
      }

      const alertsSnapshot = await getDocs(alertsQuery);

      return alertsSnapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          created_at: data.created_at?.toDate() || new Date(),
          updated_at: data.updated_at?.toDate(),
          resolved_at: data.resolved_at?.toDate(),
        } as MonitoringAlert;
      });
    } catch (error) {
      console.error("Error fetching recent alerts:", error);
      throw error;
    }
  }

  /**
   * Get upcoming interventions
   */
  async getUpcomingInterventions(
    filters?: MonitoringFilters
  ): Promise<InterventionRecord[]> {
    try {
      // Get current date at midnight
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Get interventions planned for today or future
      let interventionsQuery = query(
        collection(db, "interventions"),
        where("intervention_date", ">=", today),
        where("status", "in", ["planned", "in_progress"]),
        orderBy("intervention_date", "asc"),
        limit(10)
      );

      const interventionsSnapshot = await getDocs(interventionsQuery);

      return interventionsSnapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          intervention_date: data.intervention_date?.toDate() || new Date(),
          follow_up_date: data.follow_up_date?.toDate(),
          created_at: data.created_at?.toDate() || new Date(),
          updated_at: data.updated_at?.toDate(),
        } as InterventionRecord;
      });
    } catch (error) {
      console.error("Error fetching upcoming interventions:", error);
      throw error;
    }
  }

  /**
   * Create a new monitoring alert
   */
  async createAlert(
    alertData: Omit<MonitoringAlert, "id" | "created_at" | "updated_at">
  ): Promise<string> {
    try {
      const alertRef = await addDoc(collection(db, "monitoring_alerts"), {
        ...alertData,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      // Add to patient timeline
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: alertData.patient_ref,
        tb_code: alertData.tb_code,
        info: `⚠️ ${alertData.risk_level.toUpperCase()} RISK ALERT: ${
          alertData.details
        }`,
        created_at: serverTimestamp(),
      });

      // Optionally notify relevant healthcare workers
      await this.notifyAboutAlert(alertData);

      return alertRef.id;
    } catch (error) {
      console.error("Error creating monitoring alert:", error);
      throw error;
    }
  }

  /**
   * Notify healthcare workers about a new alert
   * @private
   */
  private async notifyAboutAlert(
    alertData: Omit<MonitoringAlert, "id" | "created_at" | "updated_at">
  ): Promise<void> {
    try {
      // Get healthcare workers related to this patient (from facility)
      const facilityQuery = query(
        collection(db, "healthcare_worker"),
        where("facility_ref", "==", alertData.patient_ref)
      );

      const facilitySnapshot = await getDocs(facilityQuery);

      const notificationPromises: Promise<any>[] = [];

      // For each healthcare worker, create a notification
      facilitySnapshot.forEach((workerDoc) => {
        const notification = {
          notified_user_ref: workerDoc.data().user_ref,
          message: `${alertData.risk_level.toUpperCase()} RISK ALERT: Patient ${
            alertData.tb_code
          } - ${alertData.details}`,
          status: "Unread",
          notification_type: "risk_alert",
          related_intake_ref: null,
          triggered_by: "system",
          patient_ref: alertData.patient_ref,
          tb_code: alertData.tb_code,
          created_at: serverTimestamp(),
        };

        notificationPromises.push(
          addDoc(collection(db, "notifications"), notification)
        );
      });

      // Wait for all notifications to be created
      await Promise.all(notificationPromises);
    } catch (error) {
      console.error("Error notifying about alert:", error);
      // Don't throw - notifications are not critical to alert creation
    }
  }

  /**
   * Update an existing alert
   */
  async updateAlert(
    alertId: string,
    updateData: Partial<MonitoringAlert>
  ): Promise<void> {
    try {
      const alertRef = doc(db, "monitoring_alerts", alertId);
      await updateDoc(alertRef, {
        ...updateData,
        updated_at: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error updating monitoring alert:", error);
      throw error;
    }
  }

  /**
   * Resolve or update an alert
   * @param alertId - The ID of the alert to resolve
   * @param status - The new status (resolved, in_progress, escalated)
   * @param notes - Resolution notes
   * @returns The updated alert
   */
  async resolveAlert(
    alertId: string,
    status: AlertStatus,
    notes: string
  ): Promise<MonitoringAlert> {
    try {
      const alertRef = doc(db, "monitoring_alerts", alertId);
      const updateData: Partial<MonitoringAlert> = {
        status,
        resolution_notes: notes,
        updated_at: serverTimestamp(),
      };

      // If the alert is being resolved, add resolution data
      if (status === "resolved") {
        updateData.resolved_at = serverTimestamp();
        updateData.resolved_by = "current-user-id"; // Should be the actual logged-in user ID
      }

      await updateDoc(alertRef, updateData);

      // Fetch the updated alert
      const alertDoc = await getDoc(alertRef);
      if (!alertDoc.exists()) {
        throw new Error("Alert not found after update");
      }

      const alertData = alertDoc.data() as MonitoringAlert;
      return {
        id: alertDoc.id,
        ...convertTimestampToDate(alertData),
      } as MonitoringAlert;
    } catch (error) {
      console.error("Error resolving alert:", error);
      throw error;
    }
  }

  /**
   * Create a new risk assessment or update an existing one
   * @param assessmentData - The risk assessment data
   * @returns The created or updated risk assessment
   */
  async createOrUpdateRiskAssessment(
    assessmentData: Omit<PatientRiskAssessment, "created_at" | "updated_at">
  ): Promise<PatientRiskAssessment> {
    try {
      let assessmentRef;
      let assessmentId = assessmentData.id;

      if (assessmentId) {
        // Update existing assessment
        assessmentRef = doc(db, "patient_risk_assessments", assessmentId);
        const { id, ...dataToUpdate } = assessmentData;

        // Convert dates to timestamps
        const timestampData: Record<string, any> = {
          ...dataToUpdate,
          updated_at: serverTimestamp(),
        };

        // Convert any Date objects to Timestamps
        if (dataToUpdate.latest_assessment_date instanceof Date) {
          timestampData.latest_assessment_date = Timestamp.fromDate(
            dataToUpdate.latest_assessment_date
          );
        }

        if (dataToUpdate.next_review_date instanceof Date) {
          timestampData.next_review_date = Timestamp.fromDate(
            dataToUpdate.next_review_date
          );
        }

        if (dataToUpdate.assessed_at instanceof Date) {
          timestampData.assessed_at = Timestamp.fromDate(
            dataToUpdate.assessed_at
          );
        }

        await updateDoc(assessmentRef, timestampData);
      } else {
        // Create new assessment
        const { id, ...dataToCreate } = assessmentData;

        // Convert any Date objects to Timestamps
        const timestampData: Record<string, any> = {
          ...dataToCreate,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        };

        if (dataToCreate.latest_assessment_date instanceof Date) {
          timestampData.latest_assessment_date = Timestamp.fromDate(
            dataToCreate.latest_assessment_date
          );
        } else if (!dataToCreate.latest_assessment_date) {
          timestampData.latest_assessment_date = serverTimestamp();
        }

        if (dataToCreate.next_review_date instanceof Date) {
          timestampData.next_review_date = Timestamp.fromDate(
            dataToCreate.next_review_date
          );
        }

        if (dataToCreate.assessed_at instanceof Date) {
          timestampData.assessed_at = Timestamp.fromDate(
            dataToCreate.assessed_at
          );
        } else if (!dataToCreate.assessed_at) {
          timestampData.assessed_at = serverTimestamp();
        }

        assessmentRef = await addDoc(
          collection(db, "patient_risk_assessments"),
          timestampData
        );

        assessmentId = assessmentRef.id;

        // Also create an entry in the patient timeline
        await addDoc(collection(db, "patient_timeline"), {
          patient_ref: dataToCreate.patient_ref,
          tb_code: dataToCreate.tb_code,
          info: `📊 Risk assessment performed: ${dataToCreate.risk_level.toUpperCase()} risk level identified`,
          created_at: serverTimestamp(),
        });
      }

      // Fetch the created/updated assessment
      const assessmentDoc = await getDoc(assessmentRef);
      if (!assessmentDoc.exists()) {
        throw new Error("Assessment not found after creation/update");
      }

      const assessmentData = assessmentDoc.data() as PatientRiskAssessment;
      return {
        id: assessmentDoc.id,
        ...convertTimestampToDate(assessmentData),
      } as PatientRiskAssessment;
    } catch (error) {
      console.error("Error creating/updating risk assessment:", error);
      throw error;
    }
  }

  /**
   * Create a new intervention
   * @param interventionData - The intervention data
   * @returns The ID of the created intervention
   */
  async createIntervention(
    interventionData: Omit<
      InterventionRecord,
      "id" | "created_at" | "updated_at"
    >
  ): Promise<string> {
    try {
      // Process dates to convert to Timestamps
      const processedData = {
        ...interventionData,
        intervention_date:
          interventionData.intervention_date instanceof Date
            ? Timestamp.fromDate(interventionData.intervention_date)
            : interventionData.intervention_date,
        follow_up_date:
          interventionData.follow_up_date instanceof Date
            ? Timestamp.fromDate(interventionData.follow_up_date)
            : interventionData.follow_up_date,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };

      // Create a new intervention
      const interventionRef = await addDoc(
        collection(db, "interventions"),
        processedData
      );

      // Add timeline entry
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: interventionData.patient_ref,
        tb_code: interventionData.tb_code,
        info: `🔄 New intervention scheduled: ${interventionData.intervention_type.replace(
          /_/g,
          " "
        )}`,
        created_at: serverTimestamp(),
      });

      return interventionRef.id;
    } catch (error) {
      console.error("Error creating intervention:", error);
      throw error;
    }
  }

  /**
   * Update intervention status
   */
  async updateInterventionStatus(
    interventionId: string,
    status: "planned" | "in_progress" | "completed" | "failed",
    notes?: string,
    outcome?: string
  ): Promise<void> {
    try {
      const interventionRef = doc(db, "interventions", interventionId);
      const interventionSnap = await getDoc(interventionRef);

      if (interventionSnap.exists()) {
        const interventionData = interventionSnap.data() as InterventionRecord;

        const updateData: any = {
          status,
          updated_at: serverTimestamp(),
        };

        if (notes) updateData.notes = notes;
        if (outcome) updateData.outcome = outcome;

        await updateDoc(interventionRef, updateData);

        // Add to patient timeline for completed or failed interventions
        if (status === "completed" || status === "failed") {
          await addDoc(collection(db, "patient_timeline"), {
            patient_ref: interventionData.patient_ref,
            tb_code: interventionData.tb_code,
            info: `${
              status === "completed" ? "✅" : "❌"
            } Intervention ${status}: ${interventionData.intervention_type} - ${
              outcome || ""
            }`,
            created_at: serverTimestamp(),
          });

          // Create follow-up intervention if needed
          if (
            status === "completed" &&
            interventionData.follow_up_required &&
            interventionData.follow_up_date
          ) {
            await this.createIntervention({
              patient_ref: interventionData.patient_ref,
              tb_code: interventionData.tb_code,
              intervention_type: interventionData.intervention_type,
              performed_by: interventionData.performed_by,
              intervention_date: interventionData.follow_up_date,
              notes: `Follow-up to previous ${
                interventionData.intervention_type
              } intervention on ${new Date(
                interventionData.intervention_date
              ).toLocaleDateString()}`,
              outcome: "",
              follow_up_required: false,
              status: "planned",
              alert_ref: interventionData.alert_ref,
            });
          }
        }
      } else {
        throw new Error("Intervention not found");
      }
    } catch (error) {
      console.error("Error updating intervention status:", error);
      throw error;
    }
  }

  /**
   * Get patient monitoring overview
   */
  async getPatientMonitoringDetails(
    patientId: string,
    tbCode: string
  ): Promise<any> {
    try {
      // Get patient risk assessment
      const riskQuery = query(
        collection(db, "patient_risk_assessments"),
        where("tb_code", "==", tbCode),
        orderBy("latest_assessment_date", "desc"),
        limit(1)
      );
      const riskSnapshot = await getDocs(riskQuery);
      const riskAssessment = riskSnapshot.empty
        ? null
        : { id: riskSnapshot.docs[0].id, ...riskSnapshot.docs[0].data() };

      // Get open alerts
      const alertsQuery = query(
        collection(db, "monitoring_alerts"),
        where("tb_code", "==", tbCode),
        where("status", "in", ["open", "in_progress"]),
        orderBy("created_at", "desc")
      );
      const alertsSnapshot = await getDocs(alertsQuery);
      const alerts = alertsSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      // Get interventions
      const interventionsQuery = query(
        collection(db, "interventions"),
        where("tb_code", "==", tbCode),
        orderBy("intervention_date", "desc"),
        limit(10)
      );
      const interventionsSnapshot = await getDocs(interventionsQuery);
      const interventions = interventionsSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      // Get monitoring history (resolved alerts)
      const historyQuery = query(
        collection(db, "monitoring_alerts"),
        where("tb_code", "==", tbCode),
        where("status", "==", "resolved"),
        orderBy("resolved_at", "desc"),
        limit(10)
      );
      const historySnapshot = await getDocs(historyQuery);
      const history = historySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      return {
        risk_assessment: riskAssessment,
        open_alerts: alerts,
        interventions,
        monitoring_history: history,
      };
    } catch (error) {
      console.error("Error fetching patient monitoring details:", error);
      throw error;
    }
  }

  /**
   * Automated risk assessment for a patient
   * This is a complex calculation based on multiple data points
   */
  async runAutomatedRiskAssessment(
    patientRef: DocumentReference,
    tbCode: string
  ): Promise<string> {
    try {
      // Initialize risk scores
      let adherenceRisk = 100; // Start with perfect score, deduct points for issues
      let clinicalRisk = 100;
      let socialRisk = 100;

      const keyRiskFactors: string[] = [];

      // 1. Check adherence data
      const intakeQuery = query(
        collection(db, "medication_intake"),
        where("tb_code", "==", tbCode),
        orderBy("intake_time", "desc"),
        limit(30) // Last 30 medication intakes
      );
      const intakeSnapshot = await getDocs(intakeQuery);

      let missedDoses = 0;
      let totalDoses = intakeSnapshot.size;

      intakeSnapshot.docs.forEach((doc) => {
        const intakeData = doc.data();
        if (intakeData.adherence_status === "Missed") {
          missedDoses++;
        }
      });

      const adherenceRate =
        totalDoses > 0 ? ((totalDoses - missedDoses) / totalDoses) * 100 : 100;
      adherenceRisk = adherenceRate;

      if (adherenceRate < 85) {
        keyRiskFactors.push("Poor medication adherence");
      }
      if (adherenceRate < 70) {
        keyRiskFactors.push("Critical medication adherence issues");
      }

      // 2. Check clinical data
      // a. Monthly checkups
      const checkupQuery = query(
        collection(db, "monthly_checkup"),
        where("tb_code", "==", tbCode),
        orderBy("checkup_date", "desc"),
        limit(1)
      );
      const checkupSnapshot = await getDocs(checkupQuery);

      if (!checkupSnapshot.empty) {
        const latestCheckup = checkupSnapshot.docs[0].data();
        const checkupDate = latestCheckup.checkup_date?.toDate() || new Date();
        const daysSinceLastCheckup = differenceInDays(new Date(), checkupDate);

        // Missing checkups reduces clinical score
        if (daysSinceLastCheckup > 45) {
          clinicalRisk -= 30;
          keyRiskFactors.push("Missed regular checkup");
        } else if (daysSinceLastCheckup > 35) {
          clinicalRisk -= 15;
          keyRiskFactors.push("Overdue for checkup");
        }

        // Side effects reduces clinical score
        if (
          latestCheckup.side_effects &&
          latestCheckup.side_effects.trim() !== ""
        ) {
          clinicalRisk -= 20;
          keyRiskFactors.push("Reported medication side effects");
        }
      } else {
        // No checkups at all is a major issue
        clinicalRisk -= 40;
        keyRiskFactors.push("No recorded checkups");
      }

      // b. Weight changes
      const weightQuery = query(
        collection(db, "patient_weights"),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "desc"),
        limit(5)
      );
      const weightSnapshot = await getDocs(weightQuery);

      if (weightSnapshot.size >= 2) {
        const latestWeight = weightSnapshot.docs[0].data().weight;
        const previousWeight = weightSnapshot.docs[1].data().weight;

        if (
          latestWeight < previousWeight &&
          (previousWeight - latestWeight) / previousWeight > 0.05
        ) {
          // Weight loss of more than 5%
          clinicalRisk -= 25;
          keyRiskFactors.push("Significant weight loss");
        }
      }

      // c. Lab results
      const labQuery = query(
        collection(db, "lab_results"),
        where("tb_code", "==", tbCode),
        orderBy("test_date", "desc"),
        limit(5)
      );
      const labSnapshot = await getDocs(labQuery);

      labSnapshot.docs.forEach((doc) => {
        const labData = doc.data();

        // Check for abnormal sputum results
        if (
          labData.test_type === "Sputum" &&
          labData.result.toLowerCase().includes("positive")
        ) {
          // Positive sputum after 2 months of treatment is concerning
          const testDate = labData.test_date?.toDate() || new Date();

          // Get treatment start date
          const treatmentQuery = query(
            collection(db, "treatment_plan"),
            where("tb_code", "==", tbCode),
            limit(1)
          );

          getDocs(treatmentQuery).then((treatmentSnapshot) => {
            if (!treatmentSnapshot.empty) {
              const treatmentData = treatmentSnapshot.docs[0].data();
              const startDate =
                treatmentData.start_date?.toDate() || new Date();
              const daysSinceTreatmentStart = differenceInDays(
                testDate,
                startDate
              );

              if (daysSinceTreatmentStart > 60) {
                clinicalRisk -= 30;
                keyRiskFactors.push("Delayed sputum conversion");
              }
            }
          });
        }

        // Check for abnormal liver function
        if (
          labData.test_type === "LFT" &&
          labData.result.toLowerCase().includes("abnormal")
        ) {
          clinicalRisk -= 25;
          keyRiskFactors.push("Abnormal liver function test");
        }
      });

      // 3. Check social support
      // This would typically involve more data sources, but for now we'll use basic data

      // For demonstration, check DOT sessions
      const dotQuery = query(
        collection(db, "dots_session"),
        where("tb_code", "==", tbCode),
        orderBy("date", "desc"),
        limit(5)
      );
      const dotSnapshot = await getDocs(dotQuery);

      let missedDotSessions = 0;

      dotSnapshot.docs.forEach((doc) => {
        const dotData = doc.data();
        if (!dotData.observed) {
          missedDotSessions++;
        }
      });

      if (missedDotSessions >= 2) {
        socialRisk -= 30;
        keyRiskFactors.push("Missing DOT sessions");
      }

      // 4. Calculate overall risk level
      // Weight the different risk components
      const weightedRisk =
        adherenceRisk * 0.4 + clinicalRisk * 0.4 + socialRisk * 0.2;

      let riskLevel: RiskLevel = "low";
      let monitoringStatus: MonitoringStatus = "stable";

      if (weightedRisk < 60) {
        riskLevel = "critical";
        monitoringStatus = "critical";
      } else if (weightedRisk < 75) {
        riskLevel = "high";
        if (adherenceRisk < 70) {
          monitoringStatus = "non_adherent";
        } else if (clinicalRisk < 70) {
          monitoringStatus = "adverse_reaction";
        } else {
          monitoringStatus = "needs_attention";
        }
      } else if (weightedRisk < 85) {
        riskLevel = "medium";
        monitoringStatus = "needs_attention";
      }

      // If no checkups and not responding, mark as lost to follow-up
      if (
        keyRiskFactors.includes("No recorded checkups") &&
        adherenceRisk < 60
      ) {
        monitoringStatus = "lost_to_followup";
      }

      // If delayed sputum conversion, mark specifically
      if (keyRiskFactors.includes("Delayed sputum conversion")) {
        monitoringStatus = "delayed_conversion";
      }

      // If both clinical and adherence issues, risk of treatment failure
      if (clinicalRisk < 70 && adherenceRisk < 70) {
        monitoringStatus = "treatment_failure_risk";
      }

      // 5. Create the risk assessment
      const now = new Date();
      const nextReviewDate = new Date();
      nextReviewDate.setDate(
        nextReviewDate.getDate() +
          (riskLevel === "critical" ? 3 : riskLevel === "high" ? 7 : 14)
      );

      // Get patient document to get patientId
      const patientSnapshot = await getDoc(patientRef);
      if (!patientSnapshot.exists()) {
        throw new Error("Patient not found");
      }
      const patientId = patientSnapshot.id;
      const patientData = patientSnapshot.data();

      // Create or update the risk assessment
      const assessmentId = await this.createOrUpdateRiskAssessment({
        patient_ref: patientRef,
        patient_id: patientId,
        tb_code: tbCode,
        risk_level: riskLevel,
        monitoring_status: monitoringStatus,
        assessment_notes: `Automated risk assessment. Key factors: ${keyRiskFactors.join(
          ", "
        )}`,
        adherence_risk: adherenceRisk,
        clinical_risk: clinicalRisk,
        social_risk: socialRisk,
        latest_assessment_date: now,
        next_review_date: nextReviewDate,
        key_risk_factors: keyRiskFactors,
        assessed_by: "system",
        assessed_at: now,
      });

      // Create alert for high or critical risk
      if (riskLevel === "high" || riskLevel === "critical") {
        await this.createAlert({
          patient_ref: patientRef,
          patient_id: patientId,
          tb_code: tbCode,
          alert_type: "automated_risk_assessment",
          risk_level: riskLevel,
          details: `Automated assessment detected ${riskLevel} risk level. Key factors: ${keyRiskFactors
            .slice(0, 3)
            .join(", ")}${keyRiskFactors.length > 3 ? "..." : ""}`,
          status: "open",
        });
      }

      // Create appropriate interventions based on findings
      if (monitoringStatus === "non_adherent") {
        await this.createIntervention({
          patient_ref: patientRef,
          patient_id: patientId,
          tb_code: tbCode,
          intervention_type: "adherence_counseling",
          status: "planned",
          notes:
            "Automatically scheduled adherence counseling due to poor medication adherence",
          intervention_date: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
          created_by: "system",
        });
      } else if (monitoringStatus === "adverse_reaction") {
        await this.createIntervention({
          patient_ref: patientRef,
          patient_id: patientId,
          tb_code: tbCode,
          intervention_type: "side_effect_management",
          status: "planned",
          notes:
            "Automatically scheduled intervention for side effect management",
          intervention_date: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
          created_by: "system",
        });
      } else if (riskLevel === "critical") {
        await this.createIntervention({
          patient_ref: patientRef,
          patient_id: patientId,
          tb_code: tbCode,
          intervention_type: "emergency_care",
          status: "planned",
          notes:
            "URGENT: Automatically scheduled emergency assessment due to critical risk level",
          intervention_date: new Date(), // Today
          created_by: "system",
        });
      }

      return assessmentId;
    } catch (error) {
      console.error("Error running automated risk assessment:", error);
      throw error;
    }
  }
}

export const monitoringService = new MonitoringService();
