const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

const {
  createComplaint,
  getMyComplaints,
  getComplaintById
} = require("../controllers/complaintController");

const router = express.Router();

// Citizen retrieves their own complaints
router.get("/my-complaints", protect, authorize("citizen"), getMyComplaints);

// Citizen retrieves a specific complaint by ID

router.get("/:id", protect, authorize("citizen"), getComplaintById);


// Citizen submits a complaint with up to 5 images
router.post(
  "/",
  protect,
  authorize("citizen"),
  upload.array("images", 5),
  createComplaint,
);

module.exports = router;
