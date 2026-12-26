
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("./config/db");
const {
  processOverdueComplaints,
} = require("./services/escalationService");

const runTest = async () => {
  try {
    await connectDB();

    console.log("\nStarting manual escalation test...\n");

    await processOverdueComplaints();

    console.log("\nEscalation test execution finished.");
  } catch (error) {
    console.error("Test failed:", error.message);
  } finally {
    await mongoose.disconnect();
    console.log("MongoDB disconnected.");
  }
};

runTest();
