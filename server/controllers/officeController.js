const Office = require("../models/Office");
const Authority = require("../models/Authority");

// ==========================================
// CREATE OFFICE
// ==========================================

const createOffice = async (req, res) => {
  try {
    const {
      name,
      code,
      authority,
      district,
      province,
      address,
      contactEmail,
      contactPhone,
    } = req.body;

    if (!name || !code || !authority || !district) {
      return res.status(400).json({
        success: false,
        message: "Name, code, authority and district are required.",
      });
    }

    // Check whether the authority exists and is active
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

    const normalizedCode = code.trim().toUpperCase();

    // Check duplicate office code
    const existingOffice = await Office.findOne({
      code: normalizedCode,
    });

    if (existingOffice) {
      return res.status(409).json({
        success: false,
        message: "An office with this code already exists.",
      });
    }

    const office = await Office.create({
      name: name.trim(),
      code: normalizedCode,
      authority,
      district: district.trim(),
      province: province || "",
      address: address || "",
      contactEmail: contactEmail || "",
      contactPhone: contactPhone || "",
    });

    return res.status(201).json({
      success: true,
      message: "Office created successfully.",
      office,
    });
  } catch (error) {
    console.error("Create office error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An office with this code already exists.",
      });
    }

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid authority ID.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while creating office.",
    });
  }
};

// ==========================================
// GET ALL OFFICES
// ==========================================

const getAllOffices = async (req, res) => {
  try {
    const offices = await Office.find({ isActive: true })
      .populate("authority", "name code")
      .sort({ name: 1 });

    return res.status(200).json({
      success: true,
      count: offices.length,
      offices,
    });
  } catch (error) {
    console.error("Get offices error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while retrieving offices.",
    });
  }
};

module.exports = {
  createOffice,
  getAllOffices,
};
