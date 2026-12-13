const mongoose = require("mongoose");

const officerProfileSchema = new mongoose.Schema(
  {
    // Link to the officer's User account
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    // Official employment information
    employeeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    authorityName: {
      type: String,
      required: true,
      trim: true,
    },

    officeName: {
      type: String,
      required: true,
      trim: true,
    },

    positionTitle: {
      type: String,
      required: true,
      trim: true,
    },

    // Reporting supervisor
    supervisor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Areas assigned to the officer
    assignedAreas: {
      type: [String],
      default: [],
    },
    emailDomainStatus: {
      type: String,
      enum: ["APPROVED_ORGANISATION", "MANUAL_REVIEW"],
      default: "MANUAL_REVIEW",
    },
  },
  {
    timestamps: true,
  },
);

const OfficerProfile = mongoose.model("OfficerProfile", officerProfileSchema);

module.exports = OfficerProfile;
