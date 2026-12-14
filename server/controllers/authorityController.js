const Authority = require("../models/Authority");

// ==========================================
// CREATE AUTHORITY
// ==========================================

const createAuthority = async (req, res) => {
  try {
    const { name, code, authorityType, description } = req.body;

    if (!name || !code || !authorityType) {
      return res.status(400).json({
        success: false,
        message: "Name, code and authority type are required.",
      });
    }

    const normalizedCode = code.trim().toUpperCase();

    const existingAuthority = await Authority.findOne({
      code: normalizedCode,
    });

    if (existingAuthority) {
      return res.status(409).json({
        success: false,
        message: "An authority with this code already exists.",
      });
    }

    const authority = await Authority.create({
      name: name.trim(),
      code: normalizedCode,
      authorityType: authorityType.trim(),
      description: description ? description.trim() : "",
      createdBy: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Authority created successfully.",
      authority,
    });
  } catch (error) {
    console.error("Create authority error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An authority with this code already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while creating authority.",
    });
  }
};

// ==========================================
// GET ALL AUTHORITIES
// ==========================================

const getAllAuthorities = async (req, res) => {
  try {
    const authorities = await Authority.find()
      .populate("createdBy", "fullName email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: authorities.length,
      authorities,
    });
  } catch (error) {
    console.error("Get authorities error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while retrieving authorities.",
    });
  }
};

module.exports = {
  createAuthority,
  getAllAuthorities,
};
