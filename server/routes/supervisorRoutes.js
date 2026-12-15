const express = require("express");

const {
  getPendingCompletionReviews,
  reviewCompletionEvidence,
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

module.exports = router;
