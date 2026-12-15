const mongoose = require("mongoose");

const repairEvidenceSchema = new mongoose.Schema(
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

    beforeImages: [
      {
        url: { type: String, required: true },
        storageKey: { type: String, default: null },
      },
    ],

    afterImages: [
      {
        url: { type: String, required: true },
        storageKey: { type: String, default: null },
      },
    ],

    repairDescription: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },

    completionDate: {
      type: Date,
      required: true,
    },

    // Evidence verification
    verificationStatus: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED", "MORE_EVIDENCE_REQUIRED"],
      default: "PENDING",
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    reviewNote: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },

    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("RepairEvidence", repairEvidenceSchema);
