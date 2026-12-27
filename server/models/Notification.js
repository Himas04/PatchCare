
const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    type: {
      type: String,
      enum: ["COMPLAINT_ESCALATED"],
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
      required: true,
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
  }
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
  }
);

module.exports = mongoose.model("Notification", notificationSchema);
