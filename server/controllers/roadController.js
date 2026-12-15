const Road = require("../models/Road");
const Authority = require("../models/Authority");
const Office = require("../models/Office");
const Area = require("../models/Area");

// ==========================================
// CREATE ROAD
// ==========================================

const createRoad = async (req, res) => {
  try {
    const {
      name,
      roadCode,
      roadType,
      authority,
      office,
      area,
      district,
      province,
      startLocation,
      endLocation,
      geometry,
    } = req.body;

    if (!name || !roadCode || !roadType || !authority || !area || !district) {
      return res.status(400).json({
        success: false,
        message:
          "Name, road code, road type, authority, area and district are required.",
      });
    }

    // Verify that the authority exists and is active
    const existingAuthority = await Authority.findOne({
      _id: authority,
      isActive: true,
    });

    if (!existingAuthority) {
      return res.status(404).json({
        success: false,
        message: "Active authority not found.",
      });
    }

    // If an office is provided, verify its authority relationship
    if (office) {
      const existingOffice = await Office.findOne({
        _id: office,
        authority,
        isActive: true,
      });

      if (!existingOffice) {
        return res.status(400).json({
          success: false,
          message:
            "The selected office is invalid, inactive or belongs to another authority.",
        });
      }
    }
    // Verify that the selected area belongs to the selected office
    const existingArea = await Area.findOne({
      _id: area,
      office,
      isActive: true,
    });

    if (!existingArea) {
      return res.status(400).json({
        success: false,
        message:
          "The selected area is invalid, inactive or does not belong to this office.",
      });
    }

    const normalizedCode = roadCode.trim().toUpperCase();

    const existingRoad = await Road.findOne({
      roadCode: normalizedCode,
    });

    if (existingRoad) {
      return res.status(409).json({
        success: false,
        message: "A road with this code already exists.",
      });
    }

    const road = await Road.create({
      name: name.trim(),
      roadCode: normalizedCode,
      roadType,
      authority,
      office: office || null,
      area,
      district: district.trim(),
      province: province || "",
      startLocation: startLocation || "",
      endLocation: endLocation || "",
      geometry: geometry || undefined,
      createdBy: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Road created successfully.",
      road,
    });
  } catch (error) {
    console.error("Create road error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A road with this code already exists.",
      });
    }

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid authority or office ID.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while creating road.",
    });
  }
};
// ==========================================
// GET ALL ROADS
// ==========================================
const getAllRoads = async (req, res) => {
  try {
    const roads = await Road.find()
      .populate("authority", "name code authorityType")
      .populate("office", "name code district")
      .populate("createdBy", "name email")
      .populate("area", "name code district")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: roads.length,
      roads,
    });
  } catch (error) {
    console.error("Get all roads error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while retrieving roads.",
    });
  }
};

// ==========================================
// UPDATE ROAD AREA
// ==========================================

const updateRoadArea = async (req, res) => {
  try {
    const { areaId } = req.body;
    const { id } = req.params;

    if (!areaId) {
      return res.status(400).json({
        success: false,
        message: "Area ID is required.",
      });
    }

    const road = await Road.findById(id);

    if (!road) {
      return res.status(404).json({
        success: false,
        message: "Road not found.",
      });
    }

    const area = await Area.findOne({
      _id: areaId,
      isActive: true,
      office: road.office,
    });

    if (!area) {
      return res.status(400).json({
        success: false,
        message:
          "The selected Area is inactive or does not belong to this Road's office.",
      });
    }

    road.area = area._id;
    await road.save();

    return res.status(200).json({
      success: true,
      message: "Road Area updated successfully.",
      road,
    });
  } catch (error) {
    console.error("Update road area error:", error);

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid Road ID or Area ID.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update Road Area.",
    });
  }
};

module.exports = {
  createRoad,
  getAllRoads,
  updateRoadArea,
};
