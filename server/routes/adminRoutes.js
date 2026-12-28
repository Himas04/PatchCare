const express = require("express");

// Middleware for authentication and authorization
const { protect, authorize } = require("../middleware/authMiddleware");

// Email domain management
const {
  addEmailDomain,
  getEmailDomains,
  updateEmailDomainStatus,
} = require("../controllers/emailDomainController");

// Officer approval management
const {
  getPendingOfficers,
  approveOfficer,
  rejectOfficer,
  getAllOfficers,
  updateOfficerAccountStatus,
  createSupervisor,
} = require("../controllers/adminController");

// Complaint management
const {
  getAllComplaintsForAdmin,
  getComplaintByIdForAdmin,
  approveComplaint,
  rejectComplaint,
  verifyComplaintRouting,
} = require("../controllers/complaintController");

// Authority management
const {
  createAuthority,
  getAllAuthorities,
} = require("../controllers/authorityController");

// Office management
const {
  createOffice,
  getAllOffices,
} = require("../controllers/officeController");

// Road management
const { createRoad, getAllRoads, updateRoadArea } = require("../controllers/roadController");

// Position management
const {
  createPosition,
  getAllPositions,
} = require("../controllers/positionController");

// Officer assignment management
const {
  assignOfficer,
    getEligibleOfficersForComplaint,
} = require("../controllers/officerAssignmentController");

// Area management
const {
  createArea,
  getAllAreas,
} = require("../controllers/areaController");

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
  addEmailDomain,
);

router.get(
  "/email-domains",
  protect,
  authorize("administrator"),
  getEmailDomains,
);

router.patch(
  "/email-domains/:id",
  protect,
  authorize("administrator"),
  updateEmailDomainStatus,
);
// Officer approval management
router.get(
  "/pending-officers",
  protect,
  authorize("administrator"),
  getPendingOfficers,
);

router.patch(
  "/officers/:id/approve",
  protect,
  authorize("administrator"),
  approveOfficer,
);

router.patch(
  "/officers/:id/reject",
  protect,
  authorize("administrator"),
  rejectOfficer,
);

// Admin officer management
router.get("/officers", protect, authorize("administrator"), getAllOfficers);

// Admin officer account status management
router.patch(
  "/officers/:id/status",
  protect,
  authorize("administrator"),
  updateOfficerAccountStatus,
);

// Admin complaint management
router.get(
  "/complaints",
  protect,
  authorize("administrator"),
  getAllComplaintsForAdmin,
);

// Admin retrieves an individual complaint
router.get(
  "/complaints/:id",
  protect,
  authorize("administrator"),
  getComplaintByIdForAdmin,
);

// Admin approves a complaint
router.patch(
  "/complaints/:id/approve",
  protect,
  authorize("administrator"),
  approveComplaint,
);

// Admin rejects a complaint
router.patch(
  "/complaints/:id/reject",
  protect,
  authorize("administrator"),
  rejectComplaint,
);

// Admin verifies complaint road, authority and office
router.patch(
  "/complaints/:id/verify-routing",
  protect,
  authorize("administrator"),
  verifyComplaintRouting
);

// Admin retrieves eligible officers for a complaint
router.get(
  "/complaints/:complaintId/eligible-officers",
  protect,
  authorize("administrator"),
  getEligibleOfficersForComplaint,
);

// Admin authority management
router.post(
  "/authorities",
  protect,
  authorize("administrator"),
  createAuthority,
);

router.get(
  "/authorities",
  protect,
  authorize("administrator"),
  getAllAuthorities,
);

// Admin office management
router.post("/offices", protect, authorize("administrator"), createOffice);

router.get("/offices", protect, authorize("administrator"), getAllOffices);

// ROAD MANAGEMENT
router.post(
  "/roads",
  protect,
  authorize("administrator"),
  createRoad
);

router.get(
  "/roads",
  protect,
  authorize("administrator"),
  getAllRoads
);

// UPDATE ROAD AREA
router.patch(
  "/roads/:id/area",
  protect,
  authorize("administrator"),
  updateRoadArea
);

// POSITION MANAGEMENT
router.post(
  "/positions",
  protect,
  authorize("administrator"),
  createPosition
);

router.get(
  "/positions",
  protect,
  authorize("administrator"),
  getAllPositions
);

// AREA MANAGEMENT
router.post(
  "/areas",
  protect,
  authorize("administrator"),
  createArea
);

router.get(
  "/areas",
  protect,
  authorize("administrator"),
  getAllAreas
);

// Admin assigns authority, office, position, supervisor and roads
router.patch(
  "/officers/:id/assign",
  protect,
  authorize("administrator"),
  assignOfficer
);

// Admin creates supervisor account
router.post(
  "/supervisors",
  protect,
  authorize("administrator"),
  createSupervisor
);

module.exports = router;
