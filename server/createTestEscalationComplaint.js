
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("./config/db");
const Complaint = require("./models/Complaint");

const runTest = async () => {
  try {
    await connectDB();

    const citizenId = "6b1e80cc75d5b3394d5aee68";
    const officerId = "6b2076188f0993702586d3ed";

    // Prevent accidentally creating duplicate test records
    const existing = await Complaint.findOne({
      description: "TEST ONLY - Automatic escalation verification",
      citizen: citizenId,
      assignedOfficer: officerId,
    });

    if (existing) {
      console.log("Test complaint already exists:", existing.complaintId);
      return;
    }

    const now = new Date();
    const elevenDaysAgo = new Date(
      now.getTime() - 11 * 24 * 60 * 60 * 1000
    );
    const tenDaysAgo = new Date(
      now.getTime() - 10 * 24 * 60 * 60 * 1000
    );

    const complaint = await Complaint.create({
      citizen: citizenId,
      description: "TEST ONLY - Automatic escalation verification",
      damageType: "POTHOLE",

      location: {
        type: "Point",
        coordinates: [80.3647, 7.4863],
        address: "Test Location, Kurunegala",
        roadName: "Test Kurunegala Main Road",
      },

      roadId: "6b215dfec98cf6e016b03c7c",
      authorityId: "6b200b81049c108e5071464d",
      officeId: "6b200c7148638d8834d8266b",

      assignedOfficer: officerId,
      assignedAt: elevenDaysAgo,

      status: "ASSIGNED",

      statusHistory: [
        {
          status: "ASSIGNED",
          updatedBy: null,
          note: "Test complaint created for automatic escalation verification.",
          updatedAt: elevenDaysAgo,
        },
      ],

      escalation: {
        level: 0,
        lastQualifyingUpdateAt: elevenDaysAgo,
        nextEscalationAt: tenDaysAgo,
        lastEscalatedAt: null,
        escalatedTo: null,
      },
    });

    console.log("\nTEST COMPLAINT CREATED SUCCESSFULLY");
    console.log("MongoDB ID:", complaint._id);
    console.log("Complaint ID:", complaint.complaintId);
    console.log("Status:", complaint.status);
    console.log("Assigned officer:", complaint.assignedOfficer);
    console.log("Escalation deadline:", complaint.escalation.nextEscalationAt);

  } catch (error) {
    console.error("Test complaint creation failed:", error);
  } finally {
    await mongoose.disconnect();
  }
};

runTest();
