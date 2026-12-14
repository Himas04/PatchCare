const mongoose = require("mongoose");

const authoritySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Authority name is required."],
      trim: true,
    },

    code: {
      type: String,
      required: [true, "Authority code is required."],
      unique: true,
      trim: true,
      uppercase: true,
    },

    authorityType: {
      type: String,
      required: [true, "Authority type is required."],
      trim: true,
    },

    description: {
      type: String,
      trim: true,
      default: "",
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

module.exports = mongoose.model("Authority", authoritySchema);
