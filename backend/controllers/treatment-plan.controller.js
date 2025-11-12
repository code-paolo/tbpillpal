const { db, admin } = require("../config/firebaseAdmin");
const {
  handlePatientDeceasedStatusUpdate,
} = require("../services/treatment-plan-cascade.service");

const updateTreatmentPlan = async (req, res) => {
  const { planId } = req.params;
  const updateData = req.body;
  const workerId = req.user?.id;

  if (!workerId)
    return res.status(401).json({ message: "Unauthorized: Missing user ID." });
  if (!planId) return res.status(400).json({ message: "Missing plan ID." });
  if (!updateData || typeof updateData !== "object")
    return res.status(400).json({ message: "Invalid request body." });

  const planRef = db.collection("treatment_plan").doc(planId);
  // *** Adjust this based on your schema (e.g., 'users' or 'healthcare_workers') ***
  const workerRef = db.collection("users").doc(workerId);

  try {
    const planDoc = await planRef.get();
    if (!planDoc.exists) {
      return res.status(404).json({ message: "Plan not found." });
    }
    const existingData = planDoc.data();
    const isSettingDeceased = updateData.status === "Deceased";

    let patientRef = null;
    let tbCode = null;
    if (isSettingDeceased) {
      patientRef = existingData?.patient_ref;
      tbCode = existingData?.tb_code;
      if (!patientRef || typeof tbCode === "undefined") {
        return res
          .status(500)
          .json({ message: "Plan data incomplete for cascade." });
      }
    }

    // Prepare data - Convert IDs to Refs, Dates to Timestamps
    const finalUpdateData = {};
    for (const key in updateData) {
      if (key.endsWith("_ref_id") && updateData[key] != null) {
        const collName = key.replace("_ref_id", "");
        let actualColl = collName;
        if (collName === "patient") actualColl = "patients";
        if (collName === "regimen") actualColl = "regimens";
        if (collName === "prescribed_by") actualColl = "users"; // Or 'healthcare_workers'
        if (collName === "relapse_reference") actualColl = "treatment_plan";
        finalUpdateData[key.replace("_id", "")] = db
          .collection(actualColl)
          .doc(updateData[key]);
      } else if (["start_date", "end_date"].includes(key) && updateData[key]) {
        try {
          finalUpdateData[key] = admin.firestore.Timestamp.fromDate(
            new Date(updateData[key])
          );
        } catch (e) {
          return res.status(400).json({ message: `Invalid date for ${key}` });
        }
      } else if (key !== "patient_ref_id") {
        finalUpdateData[key] = updateData[key];
      }
    }

    // Perform update or cascade
    if (isSettingDeceased && patientRef && typeof tbCode === "string") {
      await handlePatientDeceasedStatusUpdate(
        planId,
        patientRef,
        tbCode,
        workerRef,
        finalUpdateData
      );
      res
        .status(200)
        .json({ message: "Plan updated to Deceased and cascade initiated." });
    } else {
      await planRef.update({
        ...finalUpdateData,
        updated_at: admin.firestore.FieldValue.serverTimestamp(),
        last_updated_by_ref: workerRef,
      });
      res.status(200).json({ message: "Plan updated successfully." });
    }
  } catch (error) {
    console.error(`Error updating plan ${planId}:`, error);
    res.status(500).json({ message: `Update failed: ${error.message}` });
  }
};

module.exports = {
  updateTreatmentPlan,
};
