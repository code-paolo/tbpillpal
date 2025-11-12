import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  addDoc,
  serverTimestamp,
  doc,
  updateDoc,
  limit,
} from "firebase/firestore";
import { PatientWeight } from "../common/types/models";
import { weightBasedDosingService } from "../medications/weight-based-dosing-service";
import { tbNotificationAutomation } from "../notification-form/services/tb-notification-service";

const patientWeightsCollection = collection(db, "patient_weights");

/**
 * Get all patient weights for a specific TB code
 * @param tbCode The TB code to filter by
 * @returns Array of patient weights
 */
export const getPatientWeightsByTbCode = async (tbCode: string) => {
  try {
    const q = query(
      patientWeightsCollection,
      where("tb_code", "==", tbCode),
      orderBy("created_at", "desc")
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
      created_at: doc.data().created_at?.toDate(),
      updated_at: doc.data().updated_at?.toDate(),
    })) as PatientWeight[];
  } catch (error) {
    console.error("Error fetching patient weights by TB code:", error);
    throw error;
  }
};

/**
 * Record a new weight measurement for a patient and update treatment if needed
 * @param patientId The patient ID
 * @param tbCode The TB code
 * @param weight The new weight in kg
 * @param notes Optional notes about the weight measurement
 * @returns The ID of the created weight record
 */
export const recordPatientWeight = async (
  patientId: string,
  tbCode: string,
  weight: number,
  notes?: string
) => {
  try {
    // Validate the weight to ensure it's reasonable
    if (weight <= 0 || weight > 500) {
      throw new Error("Invalid weight value. Must be between 0 and 500 kg.");
    }

    // Create patient reference
    const patientRef = doc(db, "patients", patientId);

    // Get previous weight if any
    const previousWeights = await getPatientWeightsByTbCode(tbCode);
    const previousWeight =
      previousWeights.length > 0 ? previousWeights[0] : null;

    // Calculate weight change
    const weightChange = previousWeight ? weight - previousWeight.weight : 0;
    const weightChangePercent = previousWeight
      ? (weightChange / previousWeight.weight) * 100
      : 0;

    // Create the weight record
    const weightRecord = {
      patient_ref: patientRef,
      tb_code: tbCode,
      weight: weight,
      previous_weight: previousWeight?.weight || null,
      weight_change: weightChange,
      weight_change_percent: weightChangePercent,
      notes: notes || "",
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };

    // Save the weight record
    const docRef = await addDoc(patientWeightsCollection, weightRecord);

    // Update the patient's current weight
    await updateDoc(patientRef, {
      current_weight: weight,
      updated_at: serverTimestamp(),
    });

    // Check if this requires dosage adjustment
    const significantWeightChange = Math.abs(weightChangePercent) >= 5; // 5% change is significant

    if (significantWeightChange) {
      await updateTreatmentForWeightChange(patientId, tbCode, weight);

      // Add to patient timeline
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Significant weight ${
          weightChange > 0 ? "gain" : "loss"
        } recorded: ${weight} kg (${Math.abs(weightChangePercent).toFixed(
          1
        )}% change)`,
        created_at: serverTimestamp(),
      });
    } else {
      // Add to patient timeline for routine weight check
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Routine weight check: ${weight} kg`,
        created_at: serverTimestamp(),
      });
    }

    return docRef.id;
  } catch (error) {
    console.error("Error recording patient weight:", error);
    throw error;
  }
};

/**
 * Update treatment dosage based on significant weight changes
 * @param patientId Patient ID
 * @param tbCode TB code
 * @param newWeight New weight in kg
 */
const updateTreatmentForWeightChange = async (
  patientId: string,
  tbCode: string,
  newWeight: number
) => {
  try {
    // Get active treatment plans
    const treatmentPlansQuery = query(
      collection(db, "treatment_plans"),
      where("patient_ref", "==", doc(db, "patients", patientId)),
      where("tb_code", "==", tbCode),
      where("status", "==", "Ongoing")
    );

    const treatmentPlansSnap = await getDocs(treatmentPlansQuery);

    if (treatmentPlansSnap.empty) {
      console.log("No active treatment plans found to update");
      return;
    }

    // Update each active treatment plan
    for (const planDoc of treatmentPlansSnap.docs) {
      const planData = planDoc.data();

      // Determine if adult dosing is needed based on new weight
      const isAdult = newWeight >= 25;
      const weightBand = weightBasedDosingService.getWeightBand(
        newWeight,
        isAdult
      );
      const tabletCount = weightBasedDosingService.calculateDosage(
        newWeight,
        isAdult
      );

      // Check if dosage needs to change
      const dosageChanged =
        planData.tablet_count !== tabletCount ||
        planData.weight_band !== weightBand ||
        planData.is_adult_dosing !== isAdult;

      if (dosageChanged) {
        // Update the treatment plan
        await updateDoc(doc(db, "treatment_plans", planDoc.id), {
          current_weight: newWeight,
          weight_band: weightBand,
          tablet_count: tabletCount,
          is_adult_dosing: isAdult,
          updated_at: serverTimestamp(),
        });

        // Get active treatment phases
        const phasesQuery = query(
          collection(db, "treatment_phases"),
          where(
            "treatment_plan_ref",
            "==",
            doc(db, "treatment_plans", planDoc.id)
          ),
          where("treatment_status", "in", ["Ongoing", "Pending"])
        );

        const phasesSnap = await getDocs(phasesQuery);

        // Update each active phase
        for (const phaseDoc of phasesSnap.docs) {
          await updateDoc(doc(db, "treatment_phases", phaseDoc.id), {
            weight_band: weightBand,
            tablet_count: tabletCount,
            updated_at: serverTimestamp(),
          });
        }

        // Add to patient timeline
        await addDoc(collection(db, "patient_timeline"), {
          patient_ref: doc(db, "patients", patientId),
          tb_code: tbCode,
          info: `Medication dosage adjusted due to weight change: ${tabletCount} tablets (${weightBand})`,
          created_at: serverTimestamp(),
        });

        // Try to find an existing TB notification form for this patient/TB code
        const notificationsQuery = query(
          collection(db, "tb_notification_forms"),
          where("patient_ref", "==", doc(db, "patients", patientId)),
          where("tb_code", "==", tbCode),
          orderBy("created_at", "desc"),
          limit(1)
        );

        const notificationsSnap = await getDocs(notificationsQuery);

        if (!notificationsSnap.empty) {
          // Update the existing notification with new weight information
          const notificationDoc = notificationsSnap.docs[0];

          await updateDoc(
            doc(db, "tb_notification_forms", notificationDoc.id),
            {
              current_weight: newWeight,
              weight_band: weightBand,
              updated_at: serverTimestamp(),
              remarks: `Weight updated to ${newWeight}kg (${weightBand}). Dosage adjusted to ${tabletCount} tablets.`,
            }
          );

          console.log(
            `Updated TB notification form ${notificationDoc.id} with new weight information`
          );
        } else {
          console.log("No existing TB notification form found to update");
        }
      }
    }
  } catch (error) {
    console.error("Error updating treatment for weight change:", error);
    throw error;
  }
};
