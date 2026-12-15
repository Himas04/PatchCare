const mongoose = require("mongoose");

const areaSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Area name is required."],
      trim: true,
    },

    code: {
      type: String,
      required: [true, "Area code is required."],
      trim: true,
      uppercase: true,
    },

    office: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Office",
      required: [true, "Main office is required."],
    },

    district: {
      type: String,
      required: [true, "District is required."],
      trim: true,
    },

    province: {
      type: String,
      required: true,
      trim: true,
      default: "Western",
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

// An area code must be unique within its office.
areaSchema.index({ office: 1, code: 1 }, { unique: true });

module.exports = mongoose.model("Area", areaSchema);
