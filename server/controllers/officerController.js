const mongoose = require("mongoose");
const Complaint = require("../models/Complaint");
const Notification = require("../models/Notification");
const User = require("../models/User");

// Get complaints assigned to the logged-in officer
const getMyAssignedComplaints = async (req, res) => {
  try {
    const officerId = req.user._id || req.user.id;

    const complaints = await Complaint.find({
      assignedOfficer: officerId,
    })
      .populate("citizen", "fullName email")
      .populate("roadId", "name roadCode district")
      .populate("authorityId", "name code")
      .populate("officeId", "name code")
      .sort({ updatedAt: -1 });

    return res.status(200).json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    console.error("Get assigned complaints error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve assigned complaints.",
    });
  }
};

// Get one complaint assigned to the logged-in officer
const getAssignedComplaintById = async (req, res) => {
  try {
    const officerId = req.user._id || req.user.id;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    const complaint = await Complaint.findOne({
      _id: id,
      assignedOfficer: officerId,
    })
      .populate("citizen", "fullName email")
      .populate("roadId", "name roadCode district")
      .populate("authorityId", "name code")
      .populate("officeId", "name code");

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Assigned complaint not found.",
      });
    }

    return res.status(200).json({
      success: true,
      complaint,
    });
  } catch (error) {
    console.error("Get assigned complaint error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve complaint details.",
    });
  }
};

// Update complaint progress
const updateComplaintProgress = async (req, res) => {
  try {
    const officerId = req.user._id || req.user.id;
    const { id } = req.params;
    const { status, note } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    const allowedTransitions = {
      ASSIGNED: "UNDER_REVIEW",
      UNDER_REVIEW: "IN_PROGRESS",
    };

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

    const expectedNextStatus = allowedTransitions[complaint.status];

    if (!expectedNextStatus || status !== expectedNextStatus) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition. Current status: ${complaint.status}.`,
        expectedNextStatus: expectedNextStatus || null,
      });
    }

    complaint.status = status;

    complaint.statusHistory.push({
      status,
      updatedBy: officerId,
      note: typeof note === "string" ? note.trim() : "",
      updatedAt: new Date(),
    });

    const qualifyingUpdateDate = new Date();

    complaint.escalation.lastQualifyingUpdateAt = qualifyingUpdateDate;

    complaint.escalation.nextEscalationAt = new Date(
      qualifyingUpdateDate.getTime() + 10 * 24 * 60 * 60 * 1000,
    );

    await complaint.save();

    return res.status(200).json({
      success: true,
      message: `Complaint status updated to ${status}.`,
      complaint,
    });
  } catch (error) {
    console.error("Update complaint progress error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update complaint progress.",
    });
  }
};

// Acknowledge an assigned complaint
const acknowledgeComplaint = async (req, res) => {
  try {
    const officerId = req.user._id || req.user.id;
    const { id } = req.params;

    // Validate complaint ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    // Find complaint assigned to this officer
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

    // Only assigned complaints can be acknowledged
    if (complaint.status !== "ASSIGNED") {
      return res.status(400).json({
        success: false,
        message: "Only assigned complaints can be acknowledged.",
      });
    }

    // Prevent duplicate acknowledgement for the current assignment
    const alreadyAcknowledged = complaint.statusHistory.some(
      (entry) =>
        entry.status === "ASSIGNED" &&
        entry.updatedBy?.toString() === officerId.toString() &&
        entry.note === "Officer acknowledged the assigned complaint." &&
        new Date(entry.updatedAt) >= new Date(complaint.assignedAt),
    );

    if (alreadyAcknowledged) {
      return res.status(409).json({
        success: false,
        message: "This complaint has already been acknowledged.",
      });
    }

    const qualifyingUpdateDate = new Date();

    // Record acknowledgement
    complaint.statusHistory.push({
      status: "ASSIGNED",
      updatedBy: officerId,
      note: "Officer acknowledged the assigned complaint.",
      updatedAt: qualifyingUpdateDate,
    });

    // Reset the 10-day escalation timer
    complaint.escalation.lastQualifyingUpdateAt = qualifyingUpdateDate;

    complaint.escalation.nextEscalationAt = new Date(
      qualifyingUpdateDate.getTime() + 10 * 24 * 60 * 60 * 1000,
    );

    await complaint.save();

    return res.status(200).json({
      success: true,
      message: "Complaint acknowledged successfully.",
      complaint,
    });
  } catch (error) {
    console.error("Acknowledge complaint error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to acknowledge complaint.",
    });
  }
};

// Acknowledge a supervisor instruction
const acknowledgeSupervisorInstruction = async (req, res) => {
  try {
    const officerId = req.user._id || req.user.id;
    const { notificationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(notificationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID.",
      });
    }

    const notification = await Notification.findOne({
      _id: notificationId,
      recipient: officerId,
      type: "SUPERVISOR_INSTRUCTION",
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Supervisor instruction not found.",
      });
    }

    if (notification.instructionStatus !== "PENDING") {
      return res.status(409).json({
        success: false,
        message: "This instruction has already been acknowledged.",
      });
    }

    const complaint = await Complaint.findOne({
      _id: notification.complaint,
      assignedOfficer: officerId,
    });

    if (!complaint) {
      return res.status(403).json({
        success: false,
        message: "You are not assigned to this complaint.",
      });
    }

    const supervisor = await User.findOne({
      _id: notification.sender,
      isActive: true,
      role: "supervisor",
    });

    if (
      !supervisor ||
      !req.user.supervisor ||
      req.user.supervisor.toString() !== supervisor._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: "This instruction is not from your authorized supervisor.",
      });
    }

    const acknowledgedAt = new Date();

    notification.instructionStatus = "ACKNOWLEDGED";
    notification.acknowledgedBy = officerId;
    notification.acknowledgedAt = acknowledgedAt;
    notification.isRead = true;
    notification.readAt = acknowledgedAt;

    await notification.save();

    await Notification.create({
      recipient: supervisor._id,
      sender: officerId,
      type: "INSTRUCTION_ACKNOWLEDGED",
      title: "Instruction Acknowledged",
      message: `The officer has acknowledged your instruction for complaint ${complaint.complaintId}.`,
      complaint: complaint._id,
      escalationLevel: null,
    });

    return res.status(200).json({
      success: true,
      message: "Supervisor instruction acknowledged successfully.",
      notification,
    });
  } catch (error) {
    console.error("Acknowledge supervisor instruction error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to acknowledge supervisor instruction.",
    });
  }
};

module.exports = {
  getMyAssignedComplaints,
  getAssignedComplaintById,
  updateComplaintProgress,
  acknowledgeComplaint,
  acknowledgeSupervisorInstruction,

};
