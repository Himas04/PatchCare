const mongoose = require("mongoose");

const inspectionSchema = new mongoose.Schema(
  {
    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Complaint",
      required: true,
      index: true,
    },

    officer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    inspectionDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    observedDamageType: {
      type: String,
      enum: [
        "POTHOLE",
        "LONGITUDINAL_CRACK",
        "TRANSVERSE_CRACK",
        "ALLIGATOR_CRACK",
        "OTHER",
        "UNKNOWN",
      ],
      required: true,
    },

    damageSeverity: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      required: true,
    },

    inspectionNotes: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },

    recommendedAction: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Inspection", inspectionSchema);
