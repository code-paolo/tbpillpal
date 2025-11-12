const express = require("express");
const {
  updateTreatmentPlan,
} = require("../controllers/treatment-plan.controller");
const { verifyToken } = require("../middleware/auth.middleware"); // Correct the path to the middleware file

const router = express.Router();

// Route for updating a treatment plan (handles cascade internally)
// Example: PUT /api/treatment-plans/:planId
router.put(
  "/:planId",
  verifyToken, // Apply auth middleware
  updateTreatmentPlan
);

// Add other routes for GET, POST, DELETE for treatment plans if required
// router.get('/', verifyToken, getAllTreatmentPlans); // Example
// router.post('/', verifyToken, createTreatmentPlan); // Example

module.exports = router;
