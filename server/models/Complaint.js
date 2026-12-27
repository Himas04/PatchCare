const mongoose = require("mongoose");
const crypto = require("crypto");

const complaintSchema = new mongoose.Schema(
  {
    // Unique complaint reference
    complaintId: {
      type: String,
      unique: true,
      default: () =>
        `RD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
    },

    // Citizen who submitted the complaint
    citizen: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Complaint information
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },

    damageType: {
      type: String,
      enum: [
        "POTHOLE",
        "LONGITUDINAL_CRACK",
        "TRANSVERSE_CRACK",
        "ALLIGATOR_CRACK",
        "OTHER",
        "UNKNOWN",
      ],
      default: "UNKNOWN",
    },

    // Multiple uploaded road images
    images: {
      type: [
        {
          url: {
            type: String,
            required: true,
          },
          storageKey: {
            type: String,
            default: null,
          },
        },
      ],
      default: [],
    },

    // Legacy single image field (for existing complaints)
    image: {
      url: {
        type: String,
        default: null,
      },
      storageKey: {
        type: String,
        default: null,
      },
    },

    // GPS location: GeoJSON uses [longitude, latitude]
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number],
        required: true,
        validate: {
          validator: function (coordinates) {
            return (
              coordinates.length === 2 &&
              coordinates[0] >= -180 &&
              coordinates[0] <= 180 &&
              coordinates[1] >= -90 &&
              coordinates[1] <= 90
            );
          },
          message: "Invalid GPS coordinates.",
        },
      },
      address: {
        type: String,
        default: "",
      },
      roadName: {
        type: String,
        default: "",
      },
    },

    // AI prediction - advisory only
    aiDetection: {
      status: {
        type: String,
        enum: ["PENDING", "COMPLETED", "REVIEW_REQUIRED", "FAILED"],
        default: "PENDING",
      },
      predictedClass: {
        type: String,
        default: null,
      },
      confidence: {
        type: Number,
        min: 0,
        max: 1,
        default: null,
      },
      modelVersion: {
        type: String,
        default: null,
      },
      boundingBoxes: {
        type: [mongoose.Schema.Types.Mixed],
        default: [],
      },
      humanReviewRequired: {
        type: Boolean,
        default: false,
      },
    },

    // Assignment information
    roadId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    authorityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    officeId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    assignedOfficer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    assignedAt: {
      type: Date,
      default: null,
    },

    // Complaint lifecycle
    status: {
      type: String,
      enum: [
        "SUBMITTED",
        "REJECTED",
        "AI_ANALYSIS",
        "PENDING_AUTHORITY_VERIFICATION",
        "PENDING_OFFICER_ASSIGNMENT",
        "ASSIGNED",
        "UNDER_REVIEW",
        "IN_PROGRESS",
        "RESOLVED",
        "COMPLETION_VERIFICATION",
        "CLOSED",
        "CITIZEN_REVIEW",
        "ESCALATED",
        "REOPENED",
      ],
      default: "SUBMITTED",
    },

    // Status history
    statusHistory: [
      {
        status: {
          type: String,
          required: true,
        },
        updatedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          default: null,
        },
        note: {
          type: String,
          default: "",
        },
        updatedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    // Escalation tracking
    escalation: {
      level: {
        type: Number,
        default: 0,
        min: 0,
      },
      lastQualifyingUpdateAt: {
        type: Date,
        default: Date.now,
      },
      nextEscalationAt: {
        type: Date,
        default: null,
      },
      lastEscalatedAt: {
        type: Date,
        default: null,
      },
      escalatedTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      notificationStatus: {
        type: String,
        enum: ["PENDING", "SENT", "FAILED"],
        default: null,
      },
    },
  },
  {
    timestamps: true,
  },
);

// Geospatial index for GPS-based searches
complaintSchema.index({ location: "2dsphere" });

const Complaint = mongoose.model("Complaint", complaintSchema);

module.exports = Complaint;
