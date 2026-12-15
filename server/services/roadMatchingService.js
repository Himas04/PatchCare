const Road = require("../models/Road");

// Initial matching distance: 100 metres.
// This can be adjusted after testing with verified road data.
const MAX_ROAD_DISTANCE_METERS = 100;

const findMatchingRoad = async (longitude, latitude) => {
  try {
    // Validate GPS coordinates.
    if (
      typeof longitude !== "number" ||
      typeof latitude !== "number" ||
      !Number.isFinite(longitude) ||
      !Number.isFinite(latitude) ||
      longitude < -180 ||
      longitude > 180 ||
      latitude < -90 ||
      latitude > 90
    ) {
      throw new Error("Invalid GPS coordinates.");
    }

    // Find the nearest active registered road.
    const matchingRoad = await Road.findOne({
      isActive: true,
      geometry: {
        $near: {
          $geometry: {
            type: "Point",
            coordinates: [longitude, latitude],
          },
          $maxDistance: MAX_ROAD_DISTANCE_METERS,
        },
      },
    })
      .populate("authority")
      .populate("office");

    return matchingRoad;
  } catch (error) {
    throw error;
  }
};

module.exports = {
  findMatchingRoad,
};
