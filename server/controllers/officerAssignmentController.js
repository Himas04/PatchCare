const mongoose = require("mongoose");
const Complaint = require("../models/Complaint");

const { findEligibleOfficers } = require("../services/officerSelectionService");
const User = require("../models/User");
const Authority = require("../models/Authority");
const Office = require("../models/Office");
const Position = require("../models/Position");
const Area = require("../models/Area");
const OfficerProfile = require("../models/OfficerProfile");

// ==========================================
// ASSIGN AUTHORITY, OFFICE, POSITION,
// SUPERVISOR AND ROADS TO AN OFFICER
// ==========================================

const assignOfficer = async (req, res) => {
  try {
    const { id } = req.params;

    const { authorityId, officeId, areaId, positionId, supervisorId } =
      req.body;

    // Validate officer ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid officer ID.",
      });
    }

    // Validate required assignment details
    if (
      !authorityId ||
      !officeId ||
      !areaId ||
      !positionId 
    ) {
      return res.status(400).json({
        success: false,
        message: "Authority, office, area and position are required.",
      });
    }

    const idsToValidate = [authorityId, officeId,areaId, positionId];

    if (
      idsToValidate.some((value) => !mongoose.Types.ObjectId.isValid(value))
    ) {
      return res.status(400).json({
        success: false,
        message: "One or more assignment IDs are invalid.",
      });
    }

    // Find officer
    const officer = await User.findOne({
      _id: id,
      role: "officer",
    });

    if (!officer) {
      return res.status(404).json({
        success: false,
        message: "Officer not found.",
      });
    }

    if (!officer.isActive || officer.officerVerificationStatus !== "APPROVED") {
      return res.status(400).json({
        success: false,
        message: "Only active, approved officers can be assigned.",
      });
    }

    // Find active authority
    const authority = await Authority.findOne({
      _id: authorityId,
      isActive: true,
    });

    if (!authority) {
      return res.status(404).json({
        success: false,
        message: "Active authority not found.",
      });
    }

    // Find active office belonging to the authority
    const office = await Office.findOne({
      _id: officeId,
      authority: authority._id,
      isActive: true,
    });

    if (!office) {
      return res.status(400).json({
        success: false,
        message:
          "The selected office does not belong to this authority or is inactive.",
      });
    }

    // Find active area belonging to the selected office
    const area = await Area.findOne({
      _id: areaId,
      office: office._id,
      isActive: true,
    });

    if (!area) {
      return res.status(400).json({
        success: false,
        message:
          "The selected area does not belong to this office or is inactive.",
      });
    }

    // Find active position
    const position = await Position.findOne({
      _id: positionId,
      isActive: true,
    });

    if (!position) {
      return res.status(404).json({
        success: false,
        message: "Active position not found.",
      });
    }

    // Officer's position must allow complaint assignment
    if (!position.canReceiveComplaints) {
      return res.status(400).json({
        success: false,
        message: "This position is not authorised to receive complaints.",
      });
    }

    // Validate supervisor when provided
    let supervisor = null;

    if (supervisorId) {
      if (!mongoose.Types.ObjectId.isValid(supervisorId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid supervisor ID.",
        });
      }

      supervisor = await User.findOne({
        _id: supervisorId,
        authority: authority._id,
        isActive: true,
        officerVerificationStatus: "APPROVED",
      }).populate("position");

      if (
        !supervisor ||
        !["officer", "supervisor"].includes(supervisor.role) ||
        !supervisor.position ||
        !supervisor.position.isActive ||
        !supervisor.position.canReviewEscalations
      ) {
        return res.status(400).json({
          success: false,
          message:
            "The selected supervisor must be active, approved and authorised to review escalations.",
        });
      }

      if (supervisor._id.equals(officer._id)) {
        return res.status(400).json({
          success: false,
          message: "An officer cannot be their own supervisor.",
        });
      }
    }

    // Find existing officer profile
    const profile = await OfficerProfile.findOne({
      user: officer._id,
    });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Officer employment profile not found.",
      });
    }

    // Update User assignment
    officer.authority = authority._id;
    officer.office = office._id;
    officer.area = area._id;
    officer.position = position._id;
    officer.supervisor = supervisor ? supervisor._id : null;
    officer.assignedRoads = [];

    await officer.save();

    // Keep existing OfficerProfile fields synchronised
   profile.authorityName = authority.name;
   profile.officeName = office.name;
   profile.positionTitle = position.positionName;
   profile.supervisor = supervisor ? supervisor._id : null;
   profile.assignedAreas = [area.name];

    await profile.save();

    // Return updated assignment
    const updatedOfficer = await User.findById(officer._id)
      .select("-password")
      .populate("authority")
      .populate("office")
      .populate("area")
      .populate("position")
      .populate("supervisor", "fullName email")
      .populate("assignedRoads");

    return res.status(200).json({
      success: true,
      message: "Officer assignment completed successfully.",
      officer: updatedOfficer,
    });
  } catch (error) {
    console.error("Officer assignment error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to assign officer. Please try again.",
    });
  }
};

const getEligibleOfficersForComplaint = async (req, res) => {
  try {
    const { complaintId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(complaintId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    const complaint = await Complaint.findById(complaintId);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found.",
      });
    }

    if (complaint.status !== "PENDING_OFFICER_ASSIGNMENT") {
      return res.status(400).json({
        success: false,
        message: "This complaint is not waiting for officer assignment.",
      });
    }

    if (!complaint.roadId || !complaint.authorityId || !complaint.officeId) {
      return res.status(400).json({
        success: false,
        message: "Complaint routing must be verified first.",
      });
    }

    const eligibleOfficers = await findEligibleOfficers(complaint);

    return res.status(200).json({
      success: true,
      count: eligibleOfficers.length,
      officers: eligibleOfficers.map((item) => ({
        officer: item.officer,
        activeComplaintCount: item.activeComplaintCount,
      })),
    });
  } catch (error) {
    console.error("Get eligible officers error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve eligible officers.",
    });
  }
};

module.exports = {
  assignOfficer,
  getEligibleOfficersForComplaint,
};
