const mongoose = require("mongoose");
const Complaint = require("../models/Complaint");
const Inspection = require("../models/Inspection");

// Create an inspection for an assigned complaint
const createInspection = async (req, res) => {
  try {
    const officerId = req.user._id || req.user.id;

    if (!officerId) {
      return res.status(401).json({
        success: false,
        message: "Officer authentication information is missing.",
      });
    }
    const { id } = req.params;

    const {
      inspectionDate,
      observedDamageType,
      damageSeverity,
      inspectionNotes,
      recommendedAction,
    } = req.body;

    // Validate complaint ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    // Validate required fields
    if (
      !observedDamageType ||
      !damageSeverity ||
      !inspectionNotes ||
      !inspectionNotes.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Damage type, severity, and inspection notes are required.",
      });
    }

    // Check whether this complaint belongs to the logged-in officer
    const complaint = await Complaint.findOne({
      _id: id,
      assignedOfficer: officerId,
    });

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Assigned complaint not found.",
      });
    }

    // Only allow inspections during the review or repair stages
    if (!["UNDER_REVIEW", "IN_PROGRESS"].includes(complaint.status)) {
      return res.status(400).json({
        success: false,
        message:
          "Inspection can only be recorded for complaints under review or in progress.",
      });
    }

    // Validate inspection date if provided
    let parsedInspectionDate;

    if (inspectionDate) {
      parsedInspectionDate = new Date(inspectionDate);

      if (Number.isNaN(parsedInspectionDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid inspection date.",
        });
      }
    }

    // Create inspection record
    const inspection = await Inspection.create({
      complaint: complaint._id,
      officer: officerId,
      inspectionDate: parsedInspectionDate || new Date(),
      observedDamageType,
      damageSeverity,
      inspectionNotes,
      recommendedAction: recommendedAction || "",
    });

    // Reset the escalation timer after a successful inspection
    const qualifyingUpdateDate = new Date();

    complaint.escalation.lastQualifyingUpdateAt = qualifyingUpdateDate;

    complaint.escalation.nextEscalationAt = new Date(
      qualifyingUpdateDate.getTime() + 10 * 24 * 60 * 60 * 1000,
    );

    await complaint.save();

    const populatedInspection = await Inspection.findById(inspection._id)
      .populate("officer", "fullName email")
      .populate("complaint", "complaintId status description");

    return res.status(201).json({
      success: true,
      message: "Road inspection recorded successfully.",
      inspection: populatedInspection,
    });
  } catch (error) {
    console.error("Create inspection error:", error);

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to record road inspection.",
    });
  }
};

module.exports = {
  createInspection,
};
