const mongoose = require("mongoose");

const officeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Office name is required."],
      trim: true,
    },

    code: {
      type: String,
      required: [true, "Office code is required."],
      unique: true,
      trim: true,
      uppercase: true,
    },

    authority: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Authority",
      required: [true, "Authority is required."],
    },

    district: {
      type: String,
      required: [true, "District is required."],
      trim: true,
    },

    province: {
      type: String,
      trim: true,
      default: "",
    },

    address: {
      type: String,
      trim: true,
      default: "",
    },

    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    contactPhone: {
      type: String,
      trim: true,
      default: "",
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

officeSchema.index({ authority: 1, code: 1 }, { unique: true });

module.exports = mongoose.model("Office", officeSchema);
