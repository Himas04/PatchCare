const cron = require("node-cron");

const Complaint = require("../models/Complaint");
const User = require("../models/User");
const Position = require("../models/Position");
const Notification = require("../models/Notification");

// Find an eligible supervisor for an officer
const findEligibleSupervisor = async (officer) => {
  if (!officer || !officer.isActive) {
    return null;
  }

  if (officer.officerVerificationStatus !== "APPROVED") {
    return null;
  }

  if (!officer.supervisor) {
    return null;
  }

  const supervisor = await User.findOne({
    _id: officer.supervisor,
    isActive: true,
    role: { $in: ["supervisor", "officer"] },
  });

  if (!supervisor) {
    return null;
  }

  const position = await Position.findOne({
    _id: supervisor.position,
    isActive: true,
    canReviewEscalations: true,
  });

  if (!position) {
    return null;
  }

  return supervisor;
};

// Detect and process overdue complaints
const processOverdueComplaints = async (complaintId = null) => {
  try {
    const now = new Date();

    const overdueComplaints = await Complaint.find({
  ...(complaintId ? { _id: complaintId } : {}),
  assignedOfficer: { $ne: null },
  "escalation.nextEscalationAt": { $lte: now },
  status: {
    $in: ["ASSIGNED", "UNDER_REVIEW", "IN_PROGRESS"],
      },
    });

    console.log(`Found ${overdueComplaints.length} overdue complaints.`);

    for (const complaint of overdueComplaints) {
      const officer = await User.findById(complaint.assignedOfficer);

      const supervisor = await findEligibleSupervisor(officer);

      if (!supervisor) {
        console.log(
          `No eligible supervisor found for ${complaint.complaintId}`,
        );
        continue;
      }

      // Atomically prevent duplicate escalation.
      // A new qualifying update makes the complaint eligible again.
      const updatedComplaint = await Complaint.findOneAndUpdate(
        {
          _id: complaint._id,
          assignedOfficer: complaint.assignedOfficer,
          status: {
            $in: ["ASSIGNED", "UNDER_REVIEW", "IN_PROGRESS"],
          },
          "escalation.nextEscalationAt": { $lte: now },
          $or: [
            { "escalation.lastEscalatedAt": null },
            {
              $expr: {
                $lt: [
                  "$escalation.lastEscalatedAt",
                  "$escalation.lastQualifyingUpdateAt",
                ],
              },
            },
          ],
        },
        {
          $set: {
            "escalation.lastEscalatedAt": now,
            "escalation.escalatedTo": supervisor._id,
          },
          $inc: {
            "escalation.level": 1,
          },
          $push: {
            statusHistory: {
              status: complaint.status,
              updatedBy: null,
              note: `Automatically escalated to ${supervisor.fullName} because no qualifying update was recorded within 10 days.`,
              updatedAt: now,
            },
          },
        },
        { new: true },
      );

      if (updatedComplaint) {
  try {
    await Notification.create({
      recipient: supervisor._id,
      type: "COMPLAINT_ESCALATED",
      title: "Complaint Escalated",
      message: `Complaint ${complaint.complaintId} has been escalated to you for review.`,
      complaint: complaint._id,
      escalationLevel: updatedComplaint.escalation.level,
    });

    console.log(
      `Notification created for ${supervisor.fullName}.`,
    );
  } catch (notificationError) {
    console.error(
      `Failed to create notification for ${complaint.complaintId}:`,
      notificationError.message,
    );
  }

  console.log(
    `Complaint ${complaint.complaintId} escalated to ${supervisor.fullName}.`,
  );
}
    }
  } catch (error) {
    console.error("Overdue complaint detection error:", error);
  }
};

// Start automatic escalation checks
const startEscalationService = () => {
  console.log("Escalation service initialized.");

  cron.schedule("0 * * * *", processOverdueComplaints);
};

module.exports = {
  startEscalationService,
  processOverdueComplaints,
};
