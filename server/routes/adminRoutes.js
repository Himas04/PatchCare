const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const {
  addEmailDomain,
  getEmailDomains,
  updateEmailDomainStatus,
} = require("../controllers/emailDomainController");

const {
  getPendingOfficers,
  approveOfficer,
  rejectOfficer,
  getAllOfficers,
  updateOfficerAccountStatus
} = require("../controllers/adminController");

const router = express.Router();

// Only authenticated administrators can access this route
router.get("/dashboard", protect, authorize("administrator"), (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to the PathCare Admin Dashboard.",
    user: req.user,
  });
});

// Manage approved official email domains
router.post(
  "/email-domains",
  protect,
  authorize("administrator"),
  addEmailDomain
);

router.get(
  "/email-domains",
  protect,
  authorize("administrator"),
  getEmailDomains
);

router.patch(
  "/email-domains/:id",
  protect,
  authorize("administrator"),
  updateEmailDomainStatus
);
// Officer approval management
router.get(
  "/pending-officers",
  protect,
  authorize("administrator"),
  getPendingOfficers
);

router.patch(
  "/officers/:id/approve",
  protect,
  authorize("administrator"),
  approveOfficer
);

router.patch(
  "/officers/:id/reject",
  protect,
  authorize("administrator"),
  rejectOfficer
);

// Admin officer management
router.get(
  "/officers",
  protect,
  authorize("administrator"),
  getAllOfficers
);

// Admin officer account status management
router.patch(
  "/officers/:id/status",
  protect,
  authorize("administrator"),
  updateOfficerAccountStatus,
);  


module.exports = router;
