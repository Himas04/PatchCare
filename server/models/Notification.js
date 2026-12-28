
const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    instructionStatus: {
      type: String,
      enum: ["PENDING", "ACKNOWLEDGED"],
      default: null,
    },

    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    acknowledgedAt: {
      type: Date,
      default: null,
    },

    type: {
      type: String,
      enum: [
        "COMPLAINT_ESCALATED",
        "SUPERVISOR_INSTRUCTION",
        "INSTRUCTION_ACKNOWLEDGED",
      ],
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Complaint",
      required: true,
    },

    escalationLevel: {
      type: Number,
      default: null,
    },

    isRead: {
      type: Boolean,
      default: false,
    },

    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent duplicate notifications for the same escalation event.
notificationSchema.index(
  {
    recipient: 1,
    complaint: 1,
    type: 1,
    escalationLevel: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      type: "COMPLAINT_ESCALATED",
    },
  },
);

module.exports = mongoose.model("Notification", notificationSchema);
