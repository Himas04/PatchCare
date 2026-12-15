const mongoose = require("mongoose");
require("dotenv").config();

require("./models/Authority");
require("./models/Office");

const { findMatchingRoad } = require("./services/roadMatchingService");

const testRoadMatching = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected.");

    // Test coordinates near your registered road.
    const longitude = 80.365;
    const latitude = 7.4864;

    const road = await findMatchingRoad(longitude, latitude);

    if (road) {
      console.log("Matching road found:");
      console.log({
        name: road.name,
        roadCode: road.roadCode,
        district: road.district,
        authority: road.authority?.name,
        office: road.office?.name,
      });
    } else {
      console.log("No matching road found within 100 metres.");
    }
  } catch (error) {
    console.error("Road matching test failed:", error.message);
  } finally {
    await mongoose.disconnect();
  }
};

testRoadMatching();
