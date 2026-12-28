const mongoose = require("mongoose");

const Complaint = require("../models/Complaint");
const RepairEvidence = require("../models/RepairEvidence");
const User = require("../models/User");
const Position = require("../models/Position");
const Notification = require("../models/Notification");

// Check whether the logged-in user can review this evidence
const canReviewEvidence = async (reviewer, officer) => {
  // Administrator oversight
  if (reviewer.role === "administrator" && reviewer.isActive) {
    return true;
  }

  // Supervisor must be active
  if (
    !reviewer.isActive ||
    !["supervisor", "officer"].includes(reviewer.role)
  ) {
    return false;
  }

  // Reviewer must be the assigned officer's verified supervisor
  if (
    !officer.supervisor ||
    String(officer.supervisor) !== String(reviewer._id)
  ) {
    return false;
  }

  // Check supervisor position permission
  const position = await Position.findOne({
    _id: reviewer.position,
    isActive: true,
    canReviewEscalations: true,
  });

  return Boolean(position);
};

// Get complaints awaiting completion verification
const getPendingCompletionReviews = async (req, res) => {
  try {
    const reviewerId = req.user._id || req.user.id;

    const reviewer = await User.findById(reviewerId).populate("position");

    if (!reviewer || !reviewer.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is not authorized.",
      });
    }

    if (reviewer.role !== "administrator") {
      if (!reviewer.position?.canReviewEscalations) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to review completion evidence.",
        });
      }
    }

    const evidenceRecords = await RepairEvidence.find({
      $or: [
        { verificationStatus: "PENDING" },
        { verificationStatus: { $exists: false } },
      ],
    })
      .populate({
        path: "complaint",
        match: { status: "COMPLETION_VERIFICATION" },
        populate: [
          { path: "citizen", select: "fullName" },
          { path: "roadId", select: "name roadCode" },
        ],
      })
      .populate("officer", "fullName email supervisor")
      .sort({ submittedAt: 1 });

    const authorizedRecords = [];

    for (const evidence of evidenceRecords) {
      if (!evidence.complaint || !evidence.officer) continue;

      const allowed = await canReviewEvidence(reviewer, evidence.officer);

      if (allowed) authorizedRecords.push(evidence);
    }

    return res.status(200).json({
      success: true,
      count: authorizedRecords.length,
      evidence: authorizedRecords,
    });
  } catch (error) {
    console.error("Get pending completion reviews error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve pending completion reviews.",
    });
  }
};

const reviewCompletionEvidence = async (req, res) => {
  try {
    const reviewerId = req.user._id || req.user.id;
    const { evidenceId } = req.params;
    const { decision, reviewNote } = req.body;

    // Validate evidence ID
    if (!mongoose.Types.ObjectId.isValid(evidenceId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid evidence ID.",
      });
    }

    // Validate decision
    const allowedDecisions = ["APPROVED", "MORE_EVIDENCE_REQUIRED"];

    if (!allowedDecisions.includes(decision)) {
      return res.status(400).json({
        success: false,
        message: "Invalid review decision.",
      });
    }

    // Require a reason when requesting more evidence
    if (
      decision === "MORE_EVIDENCE_REQUIRED" &&
      (!reviewNote || !reviewNote.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "A review note is required when requesting more evidence.",
      });
    }

    const reviewer = await User.findById(reviewerId).populate("position");

    if (!reviewer || !reviewer.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is not authorized.",
      });
    }

    const evidence = await RepairEvidence.findById(evidenceId);

    if (!evidence) {
      return res.status(404).json({
        success: false,
        message: "Repair evidence not found.",
      });
    }

    // Only pending evidence can be reviewed
    if (evidence.verificationStatus !== "PENDING") {
      return res.status(400).json({
        success: false,
        message: "This evidence has already been reviewed.",
      });
    }

    const officer = await User.findById(evidence.officer);

    if (!officer || !officer.isActive) {
      return res.status(400).json({
        success: false,
        message: "The assigned officer is not active.",
      });
    }

    // Verify supervisor relationship or administrator oversight
    const allowed = await canReviewEvidence(reviewer, officer);

    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to review this evidence.",
      });
    }

    const complaint = await Complaint.findById(evidence.complaint);

    if (!complaint || complaint.status !== "COMPLETION_VERIFICATION") {
      return res.status(400).json({
        success: false,
        message: "Complaint is not awaiting completion verification.",
      });
    }

    // Save review details
    evidence.verificationStatus = decision;
    evidence.reviewedBy = reviewer._id;
    evidence.reviewedAt = new Date();
    evidence.reviewNote = reviewNote?.trim() || "";

    await evidence.save();
    // Update complaint history and escalation timing
    if (decision === "APPROVED") {
      complaint.status = "CLOSED";

      // Stop escalation for closed complaints
      complaint.escalation.nextEscalationAt = null;

      complaint.statusHistory.push({
        status: "CLOSED",
        updatedBy: reviewer._id,
        note: "Repair evidence approved by an authorized reviewer. Complaint closed.",
      });
    } else {
      // Keep the complaint in verification until further evidence is submitted
      complaint.escalation.lastQualifyingUpdateAt = new Date();
      complaint.escalation.nextEscalationAt = null;

      complaint.statusHistory.push({
        status: "COMPLETION_VERIFICATION",
        updatedBy: reviewer._id,
        note: `Further evidence requested: ${reviewNote.trim()}`,
      });
    }

    await complaint.save();

    return res.status(200).json({
      success: true,
      message:
        decision === "APPROVED"
          ? "Repair evidence approved. Complaint closed."
          : "Further repair evidence requested.",
      evidence: {
        _id: evidence._id,
        verificationStatus: evidence.verificationStatus,
        reviewedBy: evidence.reviewedBy,
        reviewedAt: evidence.reviewedAt,
        reviewNote: evidence.reviewNote,
      },
      complaint: {
        _id: complaint._id,
        complaintId: complaint.complaintId,
        status: complaint.status,
      },
    });
  } catch (error) {
    console.error("Review completion evidence error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to review completion evidence.",
    });
  }
};

// Get complaints escalated to the logged-in supervisor or administrator
const getMyEscalatedComplaints = async (req, res) => {
  try {
    const reviewerId = req.user._id || req.user.id;

    const reviewer = await User.findById(reviewerId).populate("position");

    if (!reviewer || !reviewer.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is not authorized.",
      });
    }

    // Administrators can view all escalated complaints.
    if (reviewer.role !== "administrator") {
      if (!["supervisor", "officer"].includes(reviewer.role)) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view escalated complaints.",
        });
      }

      if (
        reviewer.role === "officer" &&
        reviewer.officerVerificationStatus !== "APPROVED"
      ) {
        return res.status(403).json({
          success: false,
          message: "Your officer account is not approved.",
        });
      }

      if (
        !reviewer.position ||
        !reviewer.position.isActive ||
        !reviewer.position.canReviewEscalations
      ) {
        return res.status(403).json({
          success: false,
          message: "Your position does not have escalation review permission.",
        });
      }
    }

    // Supervisors see only complaints escalated to them.
    // Administrators can see all escalated complaints.
    const query = {
      "escalation.escalatedTo": { $ne: null },
    };

    if (reviewer.role !== "administrator") {
      query["escalation.escalatedTo"] = reviewer._id;
    }

    const complaints = await Complaint.find(query)
      .populate("citizen", "fullName email")
      .populate("assignedOfficer", "fullName email")
      .populate("escalation.escalatedTo", "fullName email")
      .populate("roadId", "name roadCode")
      .sort({ "escalation.lastEscalatedAt": -1 });

    return res.status(200).json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    console.error("Get escalated complaints error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve escalated complaints.",
    });
  }
};

// Send an instruction to the officer handling an escalated complaint
const sendOfficerInstruction = async (req, res) => {
  try {
    const supervisorId = req.user._id || req.user.id;
    const { complaintId } = req.params;
    const { message } = req.body;

    if (!mongoose.Types.ObjectId.isValid(complaintId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide an instruction message.",
      });
    }

    if (message.trim().length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Instruction message cannot exceed 2000 characters.",
      });
    }

    const supervisor = await User.findOne({
      _id: supervisorId,
      role: "supervisor",
      isActive: true,
    });

    if (!supervisor) {
      return res.status(403).json({
        success: false,
        message: "Only active supervisors can send instructions.",
      });
    }

    const position = await Position.findOne({
      _id: supervisor.position,
      isActive: true,
      canReviewEscalations: true,
    });

    if (!position) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to manage escalated complaints.",
      });
    }

    const complaint = await Complaint.findOne({
      _id: complaintId,
      "escalation.escalatedTo": supervisorId,
    });

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "This escalated complaint was not found under your supervision.",
      });
    }

    if (
      ["CLOSED", "REJECTED"].includes(complaint.status) ||
      complaint.status === "RESOLVED"
    ) {
      return res.status(400).json({
        success: false,
        message: "Instructions cannot be sent for a closed or resolved complaint.",
      });
    }

    if (!complaint.assignedOfficer) {
      return res.status(400).json({
        success: false,
        message: "No officer is assigned to this complaint.",
      });
    }

    const officer = await User.findOne({
      _id: complaint.assignedOfficer,
      role: "officer",
      isActive: true,
      supervisor: supervisorId,
    });

    if (!officer) {
      return res.status(400).json({
        success: false,
        message: "The assigned officer is not an active officer under your supervision.",
      });
    }

    const notification = await Notification.create({
      recipient: officer._id,
      sender: supervisorId,
      type: "SUPERVISOR_INSTRUCTION",
      title: "Supervisor Instruction",
      message: message.trim(),
      complaint: complaint._id,
      escalationLevel: null,
      instructionStatus: "PENDING",
    });

    return res.status(201).json({
      success: true,
      message: "Instruction sent to the assigned officer successfully.",
      notification,
    });
  } catch (error) {
    console.error("Send officer instruction error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send instruction.",
    });
  }
};

module.exports = {
  getPendingCompletionReviews,
  reviewCompletionEvidence,
  getMyEscalatedComplaints,
  sendOfficerInstruction,
};
