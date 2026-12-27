const cron = require("node-cron");

const Complaint = require("../models/Complaint");
const User = require("../models/User");
const Position = require("../models/Position");
const Notification = require("../models/Notification");

// Find an eligible direct supervisor for an officer
const findEligibleSupervisor = async (officer) => {
  if (!officer || !officer.isActive) return null;
  if (officer.officerVerificationStatus !== "APPROVED") return null;
  if (!officer.supervisor) return null;

  const supervisor = await User.findOne({
    _id: officer.supervisor,
    isActive: true,
    role: { $in: ["supervisor", "officer"] },
  });

  if (!supervisor) return null;

  const position = await Position.findOne({
    _id: supervisor.position,
    isActive: true,
    canReviewEscalations: true,
  });

  if (!position) return null;

  return supervisor;
};

// Create or retry an in-app escalation notification
const sendEscalationNotification = async (complaint) => {
  const escalationLevel = complaint.escalation.level;
  const supervisorId = complaint.escalation.escalatedTo;

  if (!supervisorId || !escalationLevel) {
    console.log(
      `Cannot send escalation notification for ${complaint.complaintId}: missing supervisor or escalation level.`,
    );
    return;
  }

  const notificationData = {
    recipient: supervisorId,
    type: "COMPLAINT_ESCALATED",
    title: "Complaint Escalated",
    message: `Complaint ${complaint.complaintId} has been escalated to you for review.`,
    complaint: complaint._id,
    escalationLevel,
  };

  try {
    await Notification.create(notificationData);

    console.log(
      `Notification created for ${complaint.complaintId}, escalation level ${escalationLevel}.`,
    );
  } catch (notificationError) {
    // Check whether the notification was already created.
    // This also handles duplicate-key errors safely.
    try {
      const existingNotification = await Notification.findOne({
        recipient: supervisorId,
        complaint: complaint._id,
        type: "COMPLAINT_ESCALATED",
        escalationLevel,
      });

      if (existingNotification) {
        console.log(
          `Notification already exists for ${complaint.complaintId}, escalation level ${escalationLevel}.`,
        );
      } else {
        console.error(
          `Notification creation failed for ${complaint.complaintId}:`,
          notificationError.message,
        );

        await Complaint.updateOne(
          {
            _id: complaint._id,
            "escalation.level": escalationLevel,
            "escalation.escalatedTo": supervisorId,
          },
          {
            $set: {
              "escalation.notificationStatus": "FAILED",
            },
          },
        );

        return;
      }
    } catch (lookupError) {
      console.error(
        `Could not verify notification for ${complaint.complaintId}:`,
        lookupError.message,
      );

      return;
    }
  }

  // Mark the notification as sent only after creation or
  // confirmation that the matching notification already exists.
  await Complaint.updateOne(
    {
      _id: complaint._id,
      "escalation.level": escalationLevel,
      "escalation.escalatedTo": supervisorId,
    },
    {
      $set: {
        "escalation.notificationStatus": "SENT",
      },
    },
  );
};

// Retry notifications without escalating the complaint again

// Retry pending notifications without escalating the complaint again
const retryPendingNotifications = async () => {
  const pendingComplaints = await Complaint.find({
    "escalation.notificationStatus": {
      $in: ["PENDING", "FAILED"],
    },
    "escalation.lastEscalatedAt": { $ne: null },
    "escalation.escalatedTo": { $ne: null },
    "escalation.level": { $gt: 0 },
  });

  if (pendingComplaints.length > 0) {
    console.log(
      `Found ${pendingComplaints.length} pending escalation notifications.`,
    );
  }

  for (const complaint of pendingComplaints) {
    await sendEscalationNotification(complaint);
  }
};


// Process overdue complaints
const processOverdueComplaints = async (complaintId = null) => {
  try {
    // Always retry notifications before processing new escalations.
    await retryPendingNotifications();

    const now = new Date();

    const overdueComplaints = await Complaint.find({
      ...(complaintId ? { _id: complaintId } : {}),
      assignedOfficer: { $ne: null },
      "escalation.nextEscalationAt": { $lte: now },

      // Do not escalate closed or otherwise inactive complaints.
      status: { $in: ["ASSIGNED", "UNDER_REVIEW", "IN_PROGRESS"] },

      // Do not overwrite an escalation whose notification
      // is still pending or failed.
      "escalation.notificationStatus": {
        $in: [null, "SENT"],
      },
    });

    console.log(`Found ${overdueComplaints.length} overdue complaints.`);

    for (const complaint of overdueComplaints) {
      const officer = await User.findById(complaint.assignedOfficer);
      const supervisor = await findEligibleSupervisor(officer);

      if (!supervisor) {
        console.log(
          `No eligible direct supervisor found for ${complaint.complaintId}.`,
        );
        continue;
      }

      const updatedComplaint = await Complaint.findOneAndUpdate(
        {
          _id: complaint._id,
          assignedOfficer: complaint.assignedOfficer,
          status: { $in: ["ASSIGNED", "UNDER_REVIEW", "IN_PROGRESS"] },
          "escalation.nextEscalationAt": { $lte: now },

          // Recheck notification state to prevent overwriting
          // an escalation that still needs notification delivery.
          "escalation.notificationStatus": {
            $in: [null, "SENT"],
          },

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
            "escalation.notificationStatus": "PENDING",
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
        console.log(
          `Complaint ${complaint.complaintId} escalated to ${supervisor.fullName}.`,
        );

        await sendEscalationNotification(updatedComplaint);
      }
    }
  } catch (error) {
    console.error("Overdue complaint detection error:", error);
  }
};

// Start hourly escalation and notification retry service
const startEscalationService = () => {
  console.log("Escalation service initialized.");

  cron.schedule("0 * * * *", processOverdueComplaints);
};

module.exports = {
  startEscalationService,
  processOverdueComplaints,
};
