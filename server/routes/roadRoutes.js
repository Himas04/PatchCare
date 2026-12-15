const express = require("express");
const router = express.Router();

const {
  createRoad,
  getAllRoads,
  updateRoadArea,
} = require("../controllers/roadController");

const { protect, authorize } = require("../middleware/authMiddleware");

// Create a road
router.post("/", protect, authorize("administrator"), createRoad);

// Get all roads
router.get("/", protect, getAllRoads);

// Update road area
router.patch("/:id/area", protect, authorize("administrator"), updateRoadArea);

module.exports = router;
