import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  getDocs,
  Timestamp,
  doc,
  documentId,
  orderBy,
  limit,
  getDoc,
} from "firebase/firestore";
import { differenceInDays } from "date-fns";
import { monitoringService } from "./monitoring-service";

/**
 * AutomatedMonitoringService
 *
 * This service handles automated monitoring of TB patients, including:
 * - Periodic risk assessments
 * - Detection of missed medications and appointments
 * - Integration with notifications and alerts
 */
class AutomatedMonitoringService {
  /**
   * Run automated monitoring checks for all active patients
   */
  async runMonitoringChecks(): Promise<void> {
    try {
      console.log("Starting automated patient monitoring checks");

      // Get all patients with active treatment plans
      const treatmentPlansQuery = query(
        collection(db, "treatment_plan"),
        where("status", "==", "Ongoing")
      );

      const treatmentPlansSnapshot = await getDocs(treatmentPlansQuery);
      console.log(
        `Found ${treatmentPlansSnapshot.size} active treatment plans to monitor`
      );

      // Process each active treatment plan
      const processingPromises = [];

      for (const planDoc of treatmentPlansSnapshot.docs) {
        const planData = planDoc.data();
        const patientId = planData.patient_id;
        const tbCode = planData.tb_code;

        // Reference to the patient
        const patientRef = doc(db, "patients", patientId);

        // Process this patient (in parallel)
        processingPromises.push(this.processPatient(patientRef, tbCode));
      }

      // Wait for all processing to complete
      await Promise.all(processingPromises);

      console.log("Automated patient monitoring completed successfully");
    } catch (error) {
      console.error("Error in automated monitoring:", error);
    }
  }

  /**
   * Process a single patient for monitoring
   */
  private async processPatient(patientRef: any, tbCode: string): Promise<void> {
    try {
      // 1. Check when the last risk assessment was done
      const riskAssessmentsQuery = query(
        collection(db, "patient_risk_assessments"),
        where("tb_code", "==", tbCode),
        orderBy("latest_assessment_date", "desc"),
        limit(1)
      );

      const riskAssessmentsSnapshot = await getDocs(riskAssessmentsQuery);
      let shouldRunAssessment = true;

      if (!riskAssessmentsSnapshot.empty) {
        const latestAssessment = riskAssessmentsSnapshot.docs[0].data();
        const assessmentDate =
          latestAssessment.latest_assessment_date?.toDate();

        if (assessmentDate) {
          const daysSinceLastAssessment = differenceInDays(
            new Date(),
            assessmentDate
          );

          // Only run a new assessment if enough time has passed
          // Check more frequently for higher risk patients
          const riskLevel = latestAssessment.risk_level;
          const assessmentInterval =
            riskLevel === "critical"
              ? 1 // Daily for critical risk
              : riskLevel === "high"
              ? 3 // Every 3 days for high risk
              : riskLevel === "medium"
              ? 7 // Weekly for medium risk
              : 14; // Every 2 weeks for low risk

          shouldRunAssessment = daysSinceLastAssessment >= assessmentInterval;
        }
      }

      // 2. Run risk assessment if needed
      if (shouldRunAssessment) {
        console.log(`Running automated risk assessment for patient: ${tbCode}`);
        await monitoringService.runAutomatedRiskAssessment(patientRef, tbCode);
      }

      // 3. Check for missed medications in the past 24 hours
      await this.checkForMissedMedications(patientRef, tbCode);

      // 4. Check for overdue appointments
      await this.checkForOverdueAppointments(patientRef, tbCode);
    } catch (error) {
      console.error(`Error processing patient ${tbCode}:`, error);
    }
  }

  /**
   * Check for missed medications
   */
  private async checkForMissedMedications(
    patientRef: any,
    tbCode: string
  ): Promise<void> {
    try {
      // Get current date and yesterday
      const now = new Date();
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);

      // Convert to timestamps
      const yesterdayTimestamp = Timestamp.fromDate(yesterday);

      // Query for intakes in the last 24 hours
      const intakeQuery = query(
        collection(db, "medication_intake"),
        where("tb_code", "==", tbCode),
        where("intake_time", ">=", yesterdayTimestamp)
      );

      const intakeSnapshot = await getDocs(intakeQuery);

      // Check for missed doses
      const missedDoses = intakeSnapshot.docs.filter(
        (doc) => doc.data().adherence_status === "Missed"
      );

      if (missedDoses.length > 0) {
        // Get patient info
        const patientSnapshot = await getDoc(patientRef);
        if (!patientSnapshot.exists()) return;

        const patientId = patientSnapshot.id;

        // Create alert for consecutive missed doses
        if (missedDoses.length >= 2) {
          // More critical if multiple doses missed
          await monitoringService.createAlert({
            patient_ref: patientRef,
            patient_id: patientId,
            tb_code: tbCode,
            alert_type: "consecutive_missed_doses",
            risk_level: "high",
            details: `Patient missed ${missedDoses.length} medication doses in the past 24 hours`,
            status: "open",
          });
        }
      }
    } catch (error) {
      console.error(`Error checking missed medications for ${tbCode}:`, error);
    }
  }

  /**
   * Check for overdue appointments
   */
  private async checkForOverdueAppointments(
    patientRef: any,
    tbCode: string
  ): Promise<void> {
    try {
      // Get current date
      const now = new Date();

      // Query for monthly checkups
      const checkupQuery = query(
        collection(db, "monthly_checkup"),
        where("tb_code", "==", tbCode),
        orderBy("checkup_date", "desc"),
        limit(1)
      );

      const checkupSnapshot = await getDocs(checkupQuery);

      if (!checkupSnapshot.empty) {
        const latestCheckup = checkupSnapshot.docs[0].data();
        const checkupDate = latestCheckup.checkup_date.toDate();
        const nextCheckupDate = latestCheckup.next_checkup_date?.toDate();

        // If next checkup is overdue
        if (nextCheckupDate && nextCheckupDate < now) {
          const daysOverdue = differenceInDays(now, nextCheckupDate);

          // Only alert if significantly overdue
          if (daysOverdue >= 3) {
            // Get patient info
            const patientSnapshot = await getDoc(patientRef);
            if (!patientSnapshot.exists()) return;

            const patientId = patientSnapshot.id;

            // Create alert
            await monitoringService.createAlert({
              patient_ref: patientRef,
              patient_id: patientId,
              tb_code: tbCode,
              alert_type: "overdue_checkup",
              risk_level: daysOverdue > 7 ? "high" : "medium",
              details: `Patient is ${daysOverdue} days overdue for scheduled checkup`,
              status: "open",
            });
          }
        }
      }
    } catch (error) {
      console.error(
        `Error checking overdue appointments for ${tbCode}:`,
        error
      );
    }
  }

  /**
   * Initialize the monitoring service to run periodically
   * This should be called on application startup
   */
  initialize(): void {
    // Run immediately on startup
    this.runMonitoringChecks().catch(console.error);

    // Schedule to run every 24 hours
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    setInterval(() => {
      this.runMonitoringChecks().catch(console.error);
    }, TWENTY_FOUR_HOURS);

    console.log("Automated monitoring service initialized");
  }
}

// Export singleton instance
export const automatedMonitoringService = new AutomatedMonitoringService();
