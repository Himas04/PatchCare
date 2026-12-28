const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");

const {
  getMyAssignedComplaints,
  getAssignedComplaintById,
  updateComplaintProgress,
  acknowledgeComplaint,
  acknowledgeSupervisorInstruction,
} = require("../controllers/officerController");

const { createInspection } = require("../controllers/inspectionController");

const {
  submitRepairEvidence,
} = require("../controllers/repairEvidenceController");

const repairEvidenceUpload = require("../middleware/repairEvidenceUpload");

const router = express.Router();

// View complaints assigned to the logged-in officer
router.get(
  "/my-complaints",
  protect,
  authorize("officer"),
  getMyAssignedComplaints,
);

// View one assigned complaint
router.get("/:id", protect, authorize("officer"), getAssignedComplaintById);

// Update complaint progress
router.patch(
  "/:id/status",
  protect,
  authorize("officer"),
  updateComplaintProgress,
);

// Record a road inspection
router.post(
  "/:id/inspections",
  protect,
  authorize("officer"),
  createInspection
);

// Submit repair evidence
router.post(
  "/:id/repair-evidence",
  protect,
  authorize("officer"),
  repairEvidenceUpload.fields([
    { name: "beforeImages", maxCount: 3 },
    { name: "afterImages", maxCount: 3 },
  ]),
  submitRepairEvidence
);

// Acknowledge an assigned complaint
router.patch(
  "/:id/acknowledge",
  protect,
  authorize("officer"),
  acknowledgeComplaint,
);

// Acknowledge a supervisor's instruction
router.patch(
  "/instructions/:notificationId/acknowledge",
  protect,
  authorize("officer"),
  acknowledgeSupervisorInstruction,
);

module.exports = router;
