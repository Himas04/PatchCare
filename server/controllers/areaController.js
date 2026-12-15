const Area = require("../models/Area");
const Office = require("../models/Office");

// Create a new area
const createArea = async (req, res) => {
  try {
    const { name, code, office, district, province, description } = req.body;

    if (!name || !code || !office || !district) {
      return res.status(400).json({
        success: false,
        message: "Name, code, office and district are required.",
      });
    }

    const officeRecord = await Office.findById(office);

    if (!officeRecord || !officeRecord.isActive) {
      return res.status(400).json({
        success: false,
        message: "Active office not found.",
      });
    }

    const existingArea = await Area.findOne({
      office,
      code: code.trim().toUpperCase(),
    });

    if (existingArea) {
      return res.status(409).json({
        success: false,
        message: "This area code already exists in this office.",
      });
    }

    const area = await Area.create({
      name,
      code,
      office,
      district,
      province: province || "Western",
      description,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Area created successfully.",
      area,
    });
  } catch (error) {
    console.error("Create area error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create area.",
    });
  }
};

// Get all areas
const getAllAreas = async (req, res) => {
  try {
    const areas = await Area.find()
      .populate("office", "name code")
      .sort({ name: 1 });

    return res.status(200).json({
      success: true,
      count: areas.length,
      areas,
    });
  } catch (error) {
    console.error("Get areas error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve areas.",
    });
  }
};

module.exports = {
  createArea,
  getAllAreas,
};
