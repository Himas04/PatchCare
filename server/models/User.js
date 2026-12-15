const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please enter a valid email"],
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 8,
      select: false,
    },

    phone: {
      type: String,
      trim: true,
      default: null,
    },

    // User role
    role: {
      type: String,
      enum: ["citizen", "officer", "supervisor", "administrator", "moderator"],
      default: "citizen",
    },

    // Officer organisation assignment
    authority: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Authority",
      default: null,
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

    position: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Position",
      default: null,
    },

    supervisor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    assignedRoads: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Road",
      },
    ],

    // Account status
    isActive: {
      type: Boolean,
      default: true,
    },

    // Email verification
    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    emailVerificationToken: {
      type: String,
      select: false,
    },

    emailVerificationExpires: {
      type: Date,
      select: false,
    },

    // Password reset
    passwordResetToken: {
      type: String,
      select: false,
    },

    passwordResetExpires: {
      type: Date,
      select: false,
    },

    // Officer verification
    officerVerificationStatus: {
      type: String,
      enum: [
        "NOT_APPLICABLE",
        "PENDING_EMAIL",
        "PENDING_APPROVAL",
        "APPROVED",
        "REJECTED",
        "INACTIVE",
      ],
      default: "NOT_APPLICABLE",
    },

    officerVerifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    officerVerifiedAt: {
      type: Date,
      default: null,
    },

    officerRejectionReason: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

const User = mongoose.model("User", userSchema);

module.exports = User;
