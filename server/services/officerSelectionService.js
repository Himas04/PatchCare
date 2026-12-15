const User = require("../models/User");
const Complaint = require("../models/Complaint");
const Road = require("../models/Road");

// Find eligible officers for a complaint
const findEligibleOfficers = async (complaint) => {
  try {
    // Find the area connected to the complaint's road
    const road = await Road.findById(complaint.roadId).select(
      "area authority office",
    );

    if (!road || !road.area) {
      return [];
    }

    // Find active, approved officers assigned to this area
    const eligibleOfficers = await User.find({
      role: "officer",
      isActive: true,
      officerVerificationStatus: "APPROVED",
      authority: complaint.authorityId,
      office: complaint.officeId,
      area: road.area,
    })
      .populate({
        path: "position",
        match: {
          isActive: true,
          canReceiveComplaints: true,
        },
      })
      .select("_id fullName email authority office area position");

    // Remove officers whose position is not eligible
    const filteredOfficers = eligibleOfficers.filter(
      (officer) => officer.position,
    );

    if (filteredOfficers.length === 0) {
      return [];
    }

    // Count active complaints assigned to each eligible officer
    const officersWithWorkload = await Promise.all(
      filteredOfficers.map(async (officer) => {
        const activeComplaintCount = await Complaint.countDocuments({
          assignedOfficer: officer._id,
          status: {
            $in: ["ASSIGNED", "UNDER_REVIEW", "IN_PROGRESS", "ESCALATED"],
          },
        });

        return {
          officer,
          activeComplaintCount,
        };
      }),
    );

    // Select the officer with the lowest active workload
    officersWithWorkload.sort(
      (a, b) => a.activeComplaintCount - b.activeComplaintCount,
    );

    return officersWithWorkload;
  } catch (error) {
    console.error("Find eligible officers error:", error);
    throw error;
  }
};

module.exports = {
  findEligibleOfficers,
};
