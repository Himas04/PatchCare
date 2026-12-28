const express = require("express");

const {
  getPendingCompletionReviews,
  reviewCompletionEvidence,
  getMyEscalatedComplaints,
  sendOfficerInstruction,
} = require("../controllers/supervisorController");

const { protect, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

// View pending completion evidence
router.get(
  "/completion-reviews",
  protect,
  authorize("supervisor", "administrator", "officer"),
  getPendingCompletionReviews,
);

// Approve evidence or request further evidence
router.patch(
  "/completion-reviews/:evidenceId",
  protect,
  authorize("supervisor", "administrator", "officer"),
  reviewCompletionEvidence,
);
// View complaints escalated to the logged-in supervisor
router.get(
  "/escalated-complaints",
  protect,
  authorize("supervisor", "administrator", "officer"),
  getMyEscalatedComplaints,
);

// Send instruction to an officer regarding a complaint
router.post(
  "/escalated-complaints/:complaintId/instructions",
  protect,
  authorize("supervisor"),
  sendOfficerInstruction,
);

module.exports = router;
