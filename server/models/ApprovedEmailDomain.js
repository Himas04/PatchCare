const mongoose = require("mongoose");

const approvedEmailDomainSchema = new mongoose.Schema(
  {
    domain: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    authorityName: {
      type: String,
      required: true,
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

const ApprovedEmailDomain = mongoose.model(
  "ApprovedEmailDomain",
  approvedEmailDomainSchema,
);

module.exports = ApprovedEmailDomain;
