const { db, admin } = require("../config/firebaseAdmin"); // Import db and admin

/**
 * Performs the cascading database updates when a patient is marked as Deceased.
 */
const handlePatientDeceasedStatusUpdate = async (
  planId,
  patientRef,
  tbCode,
  updatedByRef, // Ref to the user/worker making the change
  updatedPlanFields // Fields for the plan update (MUST include status: "Deceased")
) => {
  console.log(
    `Initiating Deceased cascade for Plan ID: ${planId}, Patient ID: ${patientRef.id}`
  );

  if (updatedPlanFields.status !== "Deceased") {
    throw new Error(
      "Service function called inappropriately - status is not Deceased."
    );
  }

  const batch = db.batch();
  const planRef = db.collection("treatment_plan").doc(planId);

  // --- Batch Operations ---

  // 1. Update Treatment Plan
  batch.update(planRef, {
    ...updatedPlanFields,
    end_date:
      updatedPlanFields.end_date ||
      admin.firestore.FieldValue.serverTimestamp(), // Ensure end date
    updated_at: admin.firestore.FieldValue.serverTimestamp(),
    status_updated_by_ref: updatedByRef, // Log who made the status change
  });
  console.log(`Batch: Updating plan ${planId}`);

  // 2. Update Reminders
  try {
    const remindersQuery = db
      .collection("reminders")
      .where("patient_ref", "==", patientRef)
      .where("status", "in", ["Pending", "Sent"]);
    const remindersSnapshot = await remindersQuery.get();
    remindersSnapshot.forEach((doc) => {
      batch.update(doc.ref, {
        status: "Patient Deceased",
        updated_at: admin.firestore.FieldValue.serverTimestamp(),
      });
    });
    console.log(`Batch: Updating ${remindersSnapshot.size} reminders.`);
  } catch (error) {
    console.error("Error querying/batching reminders update:", error);
  }

  // 3. Add Timeline Entry
  try {
    const timelineRef = db.collection("patient_timeline").doc();
    batch.set(timelineRef, {
      patient_ref: patientRef,
      tb_code: tbCode || "N/A",
      info: `Patient status updated to Deceased via treatment plan ${planId}. Marked by ${updatedByRef.path}.`,
      event_type: "StatusChange_Deceased",
      created_at: admin.firestore.FieldValue.serverTimestamp(),
      actor_ref: updatedByRef,
    });
    console.log("Batch: Adding timeline entry.");
  } catch (error) {
    console.error("Error batching timeline entry:", error);
  }

  // 4. Update Treatment Progress
  try {
    const progressQuery = db
      .collection("treatment_progress")
      .where("patient_ref", "==", patientRef)
      .where("status", "!=", "Completed");
    const progressSnapshot = await progressQuery.get();
    progressSnapshot.forEach((progressDoc) => {
      batch.update(progressDoc.ref, {
        status: "Failed (Patient Deceased)",
        recovery_percentage: 0,
        last_updated: admin.firestore.FieldValue.serverTimestamp(),
      });
    });
    console.log(`Batch: Updating ${progressSnapshot.size} progress records.`);
  } catch (error) {
    console.error("Error querying/batching progress update:", error);
  }

  // 5. Update TB Case History
  try {
    const caseHistoryQuery = db
      .collection("tb_case_history")
      .where("treatment_plan_ref", "==", planRef);
    const caseHistorySnapshot = await caseHistoryQuery.get();
    caseHistorySnapshot.forEach((caseDoc) => {
      batch.update(caseDoc.ref, {
        outcome: "Died",
        notes: `Patient deceased during this treatment episode (Plan ID: ${planId}).`,
        updated_at: admin.firestore.FieldValue.serverTimestamp(),
        outcome_date:
          updatedPlanFields.end_date ||
          admin.firestore.FieldValue.serverTimestamp(),
      });
    });
    console.log(
      `Batch: Updating ${caseHistorySnapshot.size} case history records.`
    );
  } catch (error) {
    console.error("Error querying/batching case history update:", error);
  }

  // --- Commit Batch ---
  console.log(`Committing Deceased cascade batch for Plan ID: ${planId}`);
  await batch.commit();
  console.log(`Batch commit successful for Plan ID: ${planId}`);
};

module.exports = {
  handlePatientDeceasedStatusUpdate,
};
