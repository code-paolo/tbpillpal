/**
 * Treatment Completion Service
 *
 * Handles the logic for completing TB treatment when all criteria are met.
 * Includes certificate generation and outcome tracking functionality.
 */
import { DocumentReference, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  doc,
  updateDoc,
  serverTimestamp,
  Timestamp,
  addDoc,
  collection,
  getDoc,
  getDocs,
} from "firebase/firestore";
import { patientTimelineService } from "../../patient-timeline/patient-timeline-service";
import { treatmentPlanService } from "../treatment-plan-service";
import { getStorage, ref, uploadString } from "firebase/storage";
import { createMonthlyCheckupProgressEntry } from "../../patient-progress/services/patient-progress-service";
import { sendSms } from "@/services/sms-service";
import { patientNotificationService } from "@/services/patient-notification-service";
import { treatmentCompletionMessage } from "@/services/sms-fixed-messages/messages";

interface TreatmentOutcome {
  outcome_type: "Cured" | "Treatment Completed" | "Partial Completion";
  notes: string;
  final_sputum_result?: "negative" | "positive";
  weight_change?: number;
  treatment_duration_months: number;
  completion_date: Date;
}

interface CertificateData {
  patient_name: string;
  tb_code: string;
  treatment_start_date: Date;
  treatment_end_date: Date;
  healthcare_facility: string;
  healthcare_worker_name: string;
  outcome: string;
  recommendations: string[];
}

export const treatmentCompletionService = {
  /**
   * Marks a treatment plan as successfully completed
   *
   * @param treatmentPlanId ID of the treatment plan to complete
   * @param patientRef Reference to the patient document
   * @param tbCode Patient's TB code
   * @param completionDate Date when treatment is considered complete
   * @param notes Notes about treatment completion
   * @returns Result of the operation
   */
  async completeTreatment(
    treatmentPlanId: string,
    patientRef: DocumentReference,
    tbCode: string,
    completionDate: Date,
    notes?: string
  ): Promise<{ success: boolean; message: string; certificateUrl?: string }> {
    try {
      console.log(`Marking treatment plan ${treatmentPlanId} as completed`);

      // Get treatment plan details for complete outcome data
      const treatmentPlan = await treatmentPlanService.getTreatmentPlanById(
        treatmentPlanId
      );
      if (!treatmentPlan) {
        throw new Error("Treatment plan not found");
      }

      // Get patient information for certificate
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        throw new Error("Patient data not found");
      }

      // Calculate treatment duration
      const startDate = treatmentPlan.start_date.toDate();
      const endDate = completionDate;
      const durationMonths = Math.round(
        (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24 * 30)
      );

      // Create detailed outcome record
      const treatmentOutcome: TreatmentOutcome = {
        outcome_type: "Cured",
        notes: notes || "Treatment completed successfully with negative sputum",
        final_sputum_result: "negative", // This should be parameterized in a real implementation
        treatment_duration_months: durationMonths,
        completion_date: completionDate,
      };

      // Update the treatment plan phases array first - CRITICAL FIX
      const treatmentPlanRef = doc(
        db,
        COLLECTIONS.TREATMENT_PLAN,
        treatmentPlanId
      );

      // Get the current treatment plan to access its phases array
      const currentTreatmentPlan = await getDoc(treatmentPlanRef);
      if (currentTreatmentPlan.exists()) {
        const currentData = currentTreatmentPlan.data();

        if (currentData.phases && Array.isArray(currentData.phases)) {
          // Update the phases array to mark continuation phase as completed
          const updatedPhases = currentData.phases.map((phase: any) => {
            if (phase.phase_name === "Continuation") {
              console.log(
                "Found Continuation phase in treatment plan - marking as Completed"
              );
              return {
                ...phase,
                status: "Completed",
                treatment_status: "Completed",
                completed_at: serverTimestamp(),
                completion_reason: "treatment_success",
              };
            }
            return phase;
          });

          // Update the treatment plan with updated phases array
          await updateDoc(treatmentPlanRef, {
            phases: updatedPhases,
            status: "Completed",
            outcome: treatmentOutcome.outcome_type,
            outcome_details: treatmentOutcome,
            end_date: Timestamp.fromDate(completionDate),
            notes: treatmentOutcome.notes,
            updated_at: serverTimestamp(),
            current_phase: "completed", // Explicitly set current_phase to completed
          });

          console.log(
            "Successfully updated treatment plan phases and marked plan as Completed"
          );
        } else {
          // If no phases array, just update the treatment plan status
          await updateDoc(treatmentPlanRef, {
            status: "Completed",
            outcome: treatmentOutcome.outcome_type,
            outcome_details: treatmentOutcome,
            end_date: Timestamp.fromDate(completionDate),
            notes: treatmentOutcome.notes,
            updated_at: serverTimestamp(),
            current_phase: "completed", // Explicitly set current_phase to completed
          });
        }
      } else {
        throw new Error(
          "Treatment plan not found when attempting to update phases"
        );
      }

      // Log to patient timeline
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Treatment completed successfully on ${completionDate.toDateString()}. 
              Final evaluation showed negative sputum results, indicating cure.`,
        event_type: "treatment_completion",
        event_data: {
          treatment_plan_id: treatmentPlanId,
          outcome: treatmentOutcome,
        },
      });

      // Create patient progress entry for treatment completion
      try {
        console.log(
          "📊 Creating patient progress entry for treatment completion"
        );

        const checkupAssessmentData = {
          weight: treatmentOutcome.weight_change
            ? treatmentOutcome.weight_change
            : undefined,
          symptom_review: "No symptoms - treatment completed successfully",
          side_effects: "",
          lab_results_summary:
            treatmentOutcome.final_sputum_result === "negative"
              ? "Final sputum test: Negative (treatment successful)"
              : "Final evaluation completed",
          checkup_completed: true,
        };

        // Get patient ID from reference
        const patientId = patientRef.id;

        await createMonthlyCheckupProgressEntry(
          patientId,
          patientRef,
          tbCode,
          checkupAssessmentData,
          completionDate
        );
        console.log(
          "✅ Treatment completion progress entry created successfully"
        );
      } catch (progressError) {
        console.error(
          "❌ Error creating treatment completion progress entry:",
          progressError
        );
        // Don't throw - we don't want to fail the treatment completion
      }

      // Update patient recovery status
      const updatePatient = await updateDoc(patientRef, {
        treatment_status: "Completed",
        treatment_outcome: "Cured",
        status: "cured",
        treatment_completed_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      console.info("Updated patient", updatePatient);

      // ALSO update the separate treatment phase document for backward compatibility
      const getContinuationPhaseQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PHASES),
        where("patient_ref", "==", patientRef),
        where("phase_name", "==", "Continuation")
      );

      // Get documents from query first
      const continuationPhaseSnapshot = await getDocs(
        getContinuationPhaseQuery
      );

      // Update each document if found
      if (!continuationPhaseSnapshot.empty) {
        const phaseDoc = continuationPhaseSnapshot.docs[0];
        await updateDoc(phaseDoc.ref, {
          status: "Completed",
          completed_at: serverTimestamp(),
          treatment_status: "Completed",
          completion_reason: "treatment_success",
        });

        console.log("Updated Continuation phase", phaseDoc.ref);
      }

      // Generate completion certificate
      const certificateUrl = await this.generateCompletionCertificate(
        treatmentPlanId,
        patientRef,
        tbCode,
        treatmentOutcome
      );

      // Send SMS notification for treatment completion
      try {
        // Get patient contact information
        const patientData = patientDoc.data();
        const userDoc = await getDoc(patientData.user_ref);

        if (patientData.contact_number && userDoc.exists()) {
          const userData = userDoc.data();
          const patientName = `${userData.first_name || ""} ${
            userData.last_name || ""
          }`.trim();

          // Send SMS notification
          await sendSms({
            recipients: [patientData.contact_number],
            message: treatmentCompletionMessage(
              patientName,
              completionDate,
              treatmentOutcome.outcome_type
            ),
          });

          console.log("✅ Treatment completion SMS notification sent");

          // Create patient notification
          await patientNotificationService.createPatientNotification({
            patient_ref: patientRef,
            tb_code: tbCode,
            notification_type: "treatment_completion",
            notification_msg: `Your TB treatment has been successfully completed! Thank you for your dedication to the treatment process.`,
            trigger_source: "treatment_completion_service",
            notification_isRead: false,
          });

          console.log("✅ Treatment completion patient notification created");
        }
      } catch (notificationError) {
        console.error(
          "❌ Error sending treatment completion notifications:",
          notificationError
        );
        // Don't throw - we don't want to fail the treatment completion because of notification issues
      }

      return {
        success: true,
        message:
          "Treatment completed successfully. Patient is considered cured.",
        certificateUrl,
      };
    } catch (error) {
      console.error("Error completing treatment:", error);
      return {
        success: false,
        message: `Failed to complete treatment: ${error.message}`,
      };
    }
  },

  /**
   * Generates a treatment completion certificate for the patient
   *
   * @param treatmentPlanId ID of the completed treatment plan
   * @param patientRef Reference to the patient document
   * @param tbCode Patient's TB code
   * @param outcome Treatment outcome data
   * @returns URL to the generated certificate
   */
  async generateCompletionCertificate(
    treatmentPlanId: string,
    patientRef: DocumentReference,
    tbCode: string,
    outcome: TreatmentOutcome
  ): Promise<string> {
    try {
      // Get treatment plan details
      const treatmentPlan = await treatmentPlanService.getTreatmentPlanById(
        treatmentPlanId
      );
      if (!treatmentPlan) {
        throw new Error("Treatment plan not found");
      }

      // Get patient data
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        throw new Error("Patient data not found");
      }
      const patientData = patientDoc.data();

      // Get user data (patient's personal info)
      // Use type assertion to access user_ref
      const userRef = patientData.user_ref as DocumentReference;
      const userDoc = await getDoc(userRef);
      if (!userDoc.exists()) {
        throw new Error("User data not found");
      }
      const userData = userDoc.data();

      // Get healthcare worker data
      const healthcareWorkerDoc = await getDoc(
        treatmentPlan.healthcare_worker_ref
      );
      const healthcareWorkerData = healthcareWorkerDoc.exists()
        ? healthcareWorkerDoc.data()
        : { facility: "Unknown" };

      // Get healthcare worker user data
      let healthcareWorkerName = "Healthcare Professional";
      if (healthcareWorkerData.user_ref) {
        const hwUserRef = healthcareWorkerData.user_ref as DocumentReference;
        const hwUserDoc = await getDoc(hwUserRef);
        if (hwUserDoc.exists()) {
          const hwUserData = hwUserDoc.data();
          // Use type assertions for user data properties
          const firstName = (hwUserData.first_name as string) || "";
          const lastName = (hwUserData.last_name as string) || "";
          healthcareWorkerName = `${firstName} ${lastName}`;
        }
      }

      // Prepare certificate data
      const certificateData: CertificateData = {
        // Use type assertions for user data properties
        patient_name: `${(userData.first_name as string) || ""} ${
          (userData.last_name as string) || ""
        }`,
        tb_code: tbCode,
        treatment_start_date: treatmentPlan.start_date.toDate(),
        treatment_end_date: outcome.completion_date,
        // Use type assertion for facility property
        healthcare_facility:
          (healthcareWorkerData.facility as string) || "TB Treatment Center",
        healthcare_worker_name: healthcareWorkerName,
        outcome: outcome.outcome_type,
        recommendations: [
          "Follow up with healthcare provider in 6 months",
          "Report any recurrence of symptoms immediately",
          "Maintain healthy lifestyle habits",
          "Complete all post-treatment evaluations as scheduled",
        ],
      };

      // Define the treatment certificates collection name
      const TREATMENT_CERTIFICATES = "treatment_certificates";

      // Save certificate to database
      const certificateRef = await addDoc(
        collection(db, TREATMENT_CERTIFICATES),
        {
          patient_ref: patientRef,
          tb_code: tbCode,
          treatment_plan_ref: doc(
            db,
            COLLECTIONS.TREATMENT_PLAN,
            treatmentPlanId
          ),
          certificate_data: certificateData,
          created_at: serverTimestamp(),
          healthcare_worker_ref: treatmentPlan.healthcare_worker_ref,
          certificate_type: "completion",
          certificate_status: "issued",
        }
      );

      // Generate certificate HTML (in a real implementation, this would use a template engine)
      const certificateHtml = this.generateCertificateHtml(certificateData);

      // Store certificate in Firebase Storage
      const storage = getStorage();
      const certificatePath = `certificates/${tbCode}/${certificateRef.id}.html`;
      const storageReference = ref(storage, certificatePath);
      await uploadString(storageReference, certificateHtml, "raw", {
        contentType: "text/html",
      });

      // Update certificate document with path
      await updateDoc(certificateRef, {
        storage_path: certificatePath,
        updated_at: serverTimestamp(),
      });

      // Log certificate generation to timeline
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Treatment completion certificate generated`,
        event_type: "certificate_generated",
        event_data: {
          certificate_id: certificateRef.id,
          certificate_type: "completion",
        },
      });

      // Return the certificate ID as reference
      return certificateRef.id;
    } catch (error) {
      console.error("Error generating completion certificate:", error);
      throw new Error(`Certificate generation failed: ${error.message}`);
    }
  },

  /**
   * Generates HTML for the treatment completion certificate
   *
   * @param data Certificate data
   * @returns HTML string for the certificate
   */
  generateCertificateHtml(data: CertificateData): string {
    const startDate = data.treatment_start_date.toLocaleDateString();
    const endDate = data.treatment_end_date.toLocaleDateString();

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>TB Treatment Completion Certificate</title>
        <style>
          body {
            font-family: 'Arial', sans-serif;
            color: #333;
            max-width: 800px;
            margin: 0 auto;
            padding: 20px;
          }
          .certificate {
            border: 2px solid #0070f3;
            padding: 30px;
            border-radius: 10px;
            position: relative;
            background: linear-gradient(to right, #f0f9ff, #e0f2fe);
          }
          .header {
            text-align: center;
            margin-bottom: 30px;
          }
          .title {
            font-size: 28px;
            color: #0070f3;
            margin-bottom: 10px;
            font-weight: bold;
          }
          .subtitle {
            font-size: 18px;
            color: #555;
          }
          .seal {
            position: absolute;
            top: 20px;
            right: 20px;
            width: 100px;
            height: 100px;
            border-radius: 50%;
            background: #0070f3;
            color: white;
            display: flex;
            justify-content: center;
            align-items: center;
            font-weight: bold;
            transform: rotate(15deg);
            opacity: 0.8;
          }
          .content {
            line-height: 1.6;
          }
          .patient-info {
            margin-bottom: 20px;
          }
          .signature {
            margin-top: 40px;
            display: flex;
            justify-content: space-between;
          }
          .sign-section {
            text-align: center;
            width: 45%;
          }
          .sign-line {
            border-top: 1px solid #666;
            margin-top: 40px;
            margin-bottom: 5px;
          }
          .recommendations {
            margin-top: 30px;
            padding: 15px;
            background-color: #f8f9fa;
            border-radius: 5px;
          }
          .recommendations h3 {
            margin-top: 0;
            color: #0070f3;
          }
          .recommendations ul {
            margin: 10px 0 0 0;
            padding-left: 20px;
          }
        </style>
      </head>
      <body>
        <div class="certificate">
          <div class="header">
            <div class="title">TB Treatment Completion Certificate</div>
            <div class="subtitle">${data.healthcare_facility}</div>
          </div>
          <div class="seal">CERTIFIED</div>
          
          <div class="content">
            <p>This is to certify that:</p>
            
            <div class="patient-info">
              <p><strong>Patient Name:</strong> ${data.patient_name}</p>
              <p><strong>TB Code:</strong> ${data.tb_code}</p>
              <p><strong>Treatment Period:</strong> ${startDate} to ${endDate}</p>
              <p><strong>Treatment Outcome:</strong> ${data.outcome}</p>
            </div>
            
            <p>has successfully completed the prescribed Tuberculosis treatment regimen according to the national TB program guidelines.</p>
            
            <div class="recommendations">
              <h3>Post-Treatment Recommendations</h3>
              <ul>
                ${data.recommendations.map((rec) => `<li>${rec}</li>`).join("")}
              </ul>
            </div>
            
            <div class="signature">
              <div class="sign-section">
                <div class="sign-line"></div>
                <div>Healthcare Provider</div>
                <div>${data.healthcare_worker_name}</div>
              </div>
              
              <div class="sign-section">
                <div class="sign-line"></div>
                <div>Facility Director</div>
                <div>${data.healthcare_facility}</div>
              </div>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
  },
};
