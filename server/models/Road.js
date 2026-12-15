const mongoose = require("mongoose");

const roadSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Road name is required."],
      trim: true,
    },

    roadCode: {
      type: String,
      required: [true, "Road code is required."],
      unique: true,
      trim: true,
      uppercase: true,
    },

    roadType: {
      type: String,
      enum: ["EXPRESSWAY", "NATIONAL", "PROVINCIAL", "LOCAL", "OTHER"],
      required: [true, "Road type is required."],
    },

    authority: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Authority",
      required: [true, "Responsible authority is required."],
    },

    office: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Office",
      default: null,
    },

    area: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Area",
      default: null,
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

    startLocation: {
      type: String,
      trim: true,
      default: "",
    },

    endLocation: {
      type: String,
      trim: true,
      default: "",
    },

    // Geographic road path (GeoJSON LineString)
    geometry: {
      type: {
        type: String,
        enum: ["LineString"],
      },
      coordinates: {
        type: [[Number]],
        default: undefined,
      },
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

roadSchema.index({ authority: 1, district: 1 });
roadSchema.index({ office: 1, district: 1 });
roadSchema.index({ area: 1, district: 1 });

// Geospatial index for road location matching
roadSchema.index({ geometry: "2dsphere" });

module.exports = mongoose.model("Road", roadSchema);
