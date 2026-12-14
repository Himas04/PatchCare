const Position = require("../models/Position");

// CREATE POSITION
const createPosition = async (req, res) => {
  try {
    const {
      positionName,
      positionCode,
      hierarchyLevel,
      canReceiveComplaints,
      canReviewEscalations,
    } = req.body;

    if (
      !positionName ||
      !positionCode ||
      hierarchyLevel === undefined ||
      hierarchyLevel === null
    ) {
      return res.status(400).json({
        success: false,
        message: "Position name, code and hierarchy level are required.",
      });
    }

    const normalizedCode = positionCode.trim().toUpperCase();

    const existingPosition = await Position.findOne({
      positionCode: normalizedCode,
    });

    if (existingPosition) {
      return res.status(409).json({
        success: false,
        message: "A position with this code already exists.",
      });
    }

    const position = await Position.create({
      positionName: positionName.trim(),
      positionCode: normalizedCode,
      hierarchyLevel,
      canReceiveComplaints: canReceiveComplaints ?? false,
      canReviewEscalations: canReviewEscalations ?? false,
      createdBy: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Position created successfully.",
      position,
    });
  } catch (error) {
    console.error("Create position error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A position with this code already exists.",
      });
    }

    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while creating position.",
    });
  }
};

// GET ALL POSITIONS
const getAllPositions = async (req, res) => {
  try {
    const positions = await Position.find()
      .populate("createdBy", "fullName email")
      .sort({ hierarchyLevel: 1 });

    return res.status(200).json({
      success: true,
      count: positions.length,
      positions,
    });
  } catch (error) {
    console.error("Get positions error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while retrieving positions.",
    });
  }
};

module.exports = {
  createPosition,
  getAllPositions,
};
