const ApprovedEmailDomain = require("../models/ApprovedEmailDomain");
const User = require("../models/User");
const OfficerProfile = require("../models/OfficerProfile");

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

const Position = require("../models/Position");
const Authority = require("../models/Authority");
const Office = require("../models/Office");
const Area = require("../models/Area");

// ==========================================
// APPROVED EMAIL DOMAIN MANAGEMENT
// ==========================================

// Add an approved email domain
const addEmailDomain = async (req, res) => {
  try {
    const { domain, authorityName } = req.body;

    if (!domain || !authorityName) {
      return res.status(400).json({
        success: false,
        message: "Domain and authority name are required.",
      });
    }

    const normalizedDomain = domain.trim().toLowerCase();

    const domainPattern =
      /^[a-z0-9]+([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]+([a-z0-9-]*[a-z0-9])?)+$/;

    if (!domainPattern.test(normalizedDomain)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email domain.",
      });
    }

    const existingDomain = await ApprovedEmailDomain.findOne({
      domain: normalizedDomain,
    });

    if (existingDomain) {
      return res.status(409).json({
        success: false,
        message: "This email domain already exists.",
      });
    }

    const newDomain = await ApprovedEmailDomain.create({
      domain: normalizedDomain,
      authorityName: authorityName.trim(),
      createdBy: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Approved email domain added successfully.",
      domain: newDomain,
    });
  } catch (error) {
    console.error("Add email domain error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while adding email domain.",
    });
  }
};

// Get all approved email domains
const getEmailDomains = async (req, res) => {
  try {
    const domains = await ApprovedEmailDomain.find()
      .populate("createdBy", "fullName email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: domains.length,
      domains,
    });
  } catch (error) {
    console.error("Get email domains error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while retrieving email domains.",
    });
  }
};

// Activate or deactivate an email domain
const updateEmailDomainStatus = async (req, res) => {
  try {
    const { isActive } = req.body;

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false.",
      });
    }

    const domain = await ApprovedEmailDomain.findByIdAndUpdate(
      req.params.id,
      { isActive },
      { new: true, runValidators: true },
    );

    if (!domain) {
      return res.status(404).json({
        success: false,
        message: "Email domain not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Email domain status updated successfully.",
      domain,
    });
  } catch (error) {
    console.error("Update email domain error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while updating email domain.",
    });
  }
};

// ==========================================
// OFFICER APPROVAL MANAGEMENT
// ==========================================

// Get all officers waiting for administrator approval
const getPendingOfficers = async (req, res) => {
  try {
    const pendingOfficers = await User.find({
      role: "officer",
      officerVerificationStatus: "PENDING_APPROVAL",
    })
      .select("-password -emailVerificationToken -passwordResetToken")
      .sort({ createdAt: -1 })
      .lean();

    const officersWithProfiles = await Promise.all(
      pendingOfficers.map(async (officer) => {
        const profile = await OfficerProfile.findOne({
          user: officer._id,
        }).lean();

        return {
          ...officer,
          officerProfile: profile,
        };
      }),
    );

    return res.status(200).json({
      success: true,
      count: officersWithProfiles.length,
      officers: officersWithProfiles,
    });
  } catch (error) {
    console.error("Get pending officers error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while retrieving pending officers.",
    });
  }
};

// Approve an officer
const approveOfficer = async (req, res) => {
  try {
    const { id } = req.params;

    const officer = await User.findOne({
      _id: id,
      role: "officer",
    });

    if (!officer) {
      return res.status(404).json({
        success: false,
        message: "Officer account not found.",
      });
    }

    if (!officer.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: "Officer must verify their email before approval.",
      });
    }

    if (officer.officerVerificationStatus !== "PENDING_APPROVAL") {
      return res.status(400).json({
        success: false,
        message: "Officer is not waiting for approval.",
      });
    }

    const profile = await OfficerProfile.findOne({
      user: officer._id,
    });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Officer profile not found.",
      });
    }

    officer.officerVerificationStatus = "APPROVED";
    officer.officerVerifiedBy = req.user.id;
    officer.officerVerifiedAt = new Date();
    officer.officerRejectionReason = null;

    await officer.save();

    return res.status(200).json({
      success: true,
      message: "Officer approved successfully.",
      officer: {
        id: officer._id,
        fullName: officer.fullName,
        email: officer.email,
        officerVerificationStatus: officer.officerVerificationStatus,
        officerVerifiedBy: officer.officerVerifiedBy,
        officerVerifiedAt: officer.officerVerifiedAt,
      },
    });
  } catch (error) {
    console.error("Approve officer error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while approving officer.",
    });
  }
};


const rejectOfficer = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: "A rejection reason is required.",
      });
    }

    const officer = await User.findOne({
      _id: id,
      role: "officer",
    });

    if (!officer) {
      return res.status(404).json({
        success: false,
        message: "Officer account not found.",
      });
    }

    if (officer.officerVerificationStatus !== "PENDING_APPROVAL") {
      return res.status(400).json({
        success: false,
        message: "Officer is not waiting for approval.",
      });
    }

    officer.officerVerificationStatus = "REJECTED";
    officer.officerVerifiedBy = req.user.id;
    officer.officerVerifiedAt = new Date();
    officer.officerRejectionReason = reason.trim();

    await officer.save();

    return res.status(200).json({
      success: true,
      message: "Officer rejected successfully.",
      officer: {
        id: officer._id,
        fullName: officer.fullName,
        email: officer.email,
        officerVerificationStatus: officer.officerVerificationStatus,
        officerRejectionReason: officer.officerRejectionReason,
      },
    });
  } catch (error) {
    console.error("Reject officer error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while rejecting officer.",
    });
  }
};

// ==========================================
// ADMIN OFFICER MANAGEMENT
// ==========================================

// Get all officers with optional status filtering
const getAllOfficers = async (req, res) => {
  try {
    const { status } = req.query;

    const filter = {
      role: "officer",
    };

    const allowedStatuses = [
      "PENDING_EMAIL",
      "PENDING_APPROVAL",
      "APPROVED",
      "REJECTED",
      "INACTIVE",
    ];

    if (status) {
      const normalizedStatus = status.toUpperCase();

      if (!allowedStatuses.includes(normalizedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid officer verification status.",
        });
      }

      filter.officerVerificationStatus = normalizedStatus;
    }

    const officers = await User.find(filter)
      .select(
        "fullName email phone role isActive isEmailVerified officerVerificationStatus officerVerifiedAt officerRejectionReason createdAt"
      )
      .sort({ createdAt: -1 })
      .lean();

    const officersWithProfiles = await Promise.all(
      officers.map(async (officer) => {
        const profile = await OfficerProfile.findOne({
          user: officer._id,
        })
          .select(
            "employeeId authorityName officeName positionTitle supervisor assignedAreas emailDomainStatus"
          )
          .lean();

        return {
          ...officer,
          officerProfile: profile,
        };
      })
    );

    return res.status(200).json({
      success: true,
      count: officersWithProfiles.length,
      officers: officersWithProfiles,
    });
  } catch (error) {
    console.error("Get all officers error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while retrieving officers.",
    });
  }
};

// ==========================================
// ADMIN OFFICER ACCOUNT STATUS MANAGEMENT
// ==========================================

const updateOfficerAccountStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false.",
      });
    }

    const officer = await User.findOne({
      _id: id,
      role: "officer",
    });

    if (!officer) {
      return res.status(404).json({
        success: false,
        message: "Officer account not found.",
      });
    }

    if (isActive) {
      if (officer.officerVerificationStatus !== "INACTIVE") {
        return res.status(400).json({
          success: false,
          message: "Only inactive officers can be reactivated.",
        });
      }

      officer.isActive = true;
      officer.officerVerificationStatus = "APPROVED";
    } else {
      if (officer.officerVerificationStatus !== "APPROVED") {
        return res.status(400).json({
          success: false,
          message: "Only approved officers can be deactivated.",
        });
      }

      officer.isActive = false;
      officer.officerVerificationStatus = "INACTIVE";
    }

    await officer.save();

    return res.status(200).json({
      success: true,
      message: isActive
        ? "Officer account reactivated successfully."
        : "Officer account deactivated successfully.",
      officer: {
        id: officer._id,
        fullName: officer.fullName,
        email: officer.email,
        isActive: officer.isActive,
        officerVerificationStatus: officer.officerVerificationStatus,
      },
    });
  } catch (error) {
    console.error("Update officer account status error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while updating officer account.",
    });
  }
};


// ==========================================
// SUPERVISOR ACCOUNT MANAGEMENT
// ==========================================

const createSupervisor = async (req, res) => {
  try {
    const {
      fullName,
      email,
      password,
      phone,
      authority,
      office,
      area,
      position,
    } = req.body;

    // Validate required fields
    if (
      !fullName ||
      !email ||
      !password ||
      !authority ||
      !office ||
      !area ||
      !position
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required supervisor details.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    // Validate MongoDB IDs
    const ids = [authority, office, area, position];

    if (!ids.every((id) => mongoose.Types.ObjectId.isValid(id))) {
      return res.status(400).json({
        success: false,
        message: "One or more organisation IDs are invalid.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check duplicate email
    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    // Verify organisation records
    const [authorityRecord, officeRecord, areaRecord, positionRecord] =
      await Promise.all([
        Authority.findById(authority),
        Office.findById(office),
        Area.findById(area),
        Position.findById(position),
      ]);

    if (!authorityRecord || !officeRecord || !areaRecord) {
      return res.status(404).json({
        success: false,
        message: "Authority, office or area record not found.",
      });
    }

    // Supervisor position must have review permission
    if (
      !positionRecord ||
      !positionRecord.isActive ||
      positionRecord.canReviewEscalations !== true
    ) {
      return res.status(400).json({
        success: false,
        message: "Selected position is not authorised to review escalations.",
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create supervisor account
    const supervisor = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      phone,
      role: "supervisor",
      authority,
      office,
      area,
      position,
      supervisor: null,
      isActive: true,
      isEmailVerified: true,
      officerVerificationStatus: "APPROVED",
      officerVerifiedBy: req.user._id,
      officerVerifiedAt: new Date(),
    });

    return res.status(201).json({
      success: true,
      message: "Supervisor account created successfully.",
      supervisor: {
        id: supervisor._id,
        fullName: supervisor.fullName,
        email: supervisor.email,
        role: supervisor.role,
        authority: supervisor.authority,
        office: supervisor.office,
        area: supervisor.area,
        position: supervisor.position,
      },
    });
  } catch (error) {
    console.error("Create supervisor error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while creating supervisor.",
    });
  }
};



// ==========================================
// EXPORT CONTROLLER FUNCTIONS
// ==========================================

module.exports = {
  // Email domain functions
  addEmailDomain,
  getEmailDomains,
  updateEmailDomainStatus,

  // Officer approval functions
  getPendingOfficers,
  approveOfficer,
  rejectOfficer,

  // Admin officer management functions
    getAllOfficers,

    // Admin officer account status management functions
    updateOfficerAccountStatus,

    // Supervisor account management functions
    createSupervisor,
};
