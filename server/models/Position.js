const mongoose = require("mongoose");

const positionSchema = new mongoose.Schema(
  {
    positionName: {
      type: String,
      required: [true, "Position name is required."],
      trim: true,
    },

    positionCode: {
      type: String,
      required: [true, "Position code is required."],
      unique: true,
      trim: true,
      uppercase: true,
    },

    hierarchyLevel: {
      type: Number,
      required: [true, "Hierarchy level is required."],
      min: 1,
    },

    canReceiveComplaints: {
      type: Boolean,
      default: false,
    },

    canReviewEscalations: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

module.exports = mongoose.model("Position", positionSchema);
