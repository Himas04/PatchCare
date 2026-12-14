const mongoose = require("mongoose");

const User = require("../models/User");
const Authority = require("../models/Authority");
const Office = require("../models/Office");
const Position = require("../models/Position");
const Road = require("../models/Road");
const OfficerProfile = require("../models/OfficerProfile");

// ==========================================
// ASSIGN AUTHORITY, OFFICE, POSITION,
// SUPERVISOR AND ROADS TO AN OFFICER
// ==========================================

const assignOfficer = async (req, res) => {
  try {
    const { id } = req.params;

    const { authorityId, officeId, positionId, supervisorId, assignedRoadIds } =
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
      !positionId ||
      !Array.isArray(assignedRoadIds) ||
      assignedRoadIds.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Authority, office, position and at least one road are required.",
      });
    }

    const idsToValidate = [
      authorityId,
      officeId,
      positionId,
      ...assignedRoadIds,
    ];

    if (
      idsToValidate.some((value) => !mongoose.Types.ObjectId.isValid(value))
    ) {
      return res.status(400).json({
        success: false,
        message: "One or more assignment IDs are invalid.",
      });
    }

    // Prevent duplicate road IDs
    const uniqueRoadIds = [...new Set(assignedRoadIds.map(String))];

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

    // Find and validate assigned roads
    const roads = await Road.find({
      _id: { $in: uniqueRoadIds },
      authority: authority._id,
      isActive: true,
      $or: [{ office: office._id }, { office: null }],
    });

    if (roads.length !== uniqueRoadIds.length) {
      return res.status(400).json({
        success: false,
        message:
          "One or more roads are inactive, invalid or do not belong to the selected authority and office.",
      });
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
    officer.position = position._id;
    officer.supervisor = supervisor ? supervisor._id : null;
    officer.assignedRoads = roads.map((road) => road._id);

    await officer.save();

    // Keep existing OfficerProfile fields synchronised
    profile.authorityName = authority.name;
    profile.officeName = office.name;
    profile.positionTitle = position.positionName;
    profile.supervisor = supervisor ? supervisor._id : null;
    profile.assignedAreas = [...new Set(roads.map((road) => road.district))];

    await profile.save();

    // Return updated assignment
    const updatedOfficer = await User.findById(officer._id)
      .select("-password")
      .populate("authority")
      .populate("office")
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

module.exports = {
  assignOfficer,
};
