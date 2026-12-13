const ApprovedEmailDomain = require("../models/ApprovedEmailDomain");

// Add an approved email domain
const addEmailDomain = async (req, res) => {
  try {
    const { domain, authorityName } = req.body;

    if (!domain || !authorityName) {
      return res.status(400).json({
        success: false,
        message: "Domain and authority name are required.",
      });
    }

    const normalizedDomain = domain.trim().toLowerCase();

    // Basic domain format validation
    const domainPattern =
      /^[a-z0-9]+([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]+([a-z0-9-]*[a-z0-9])?)+$/;

    if (!domainPattern.test(normalizedDomain)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email domain.",
      });
    }

    const existingDomain = await ApprovedEmailDomain.findOne({
      domain: normalizedDomain,
    });

    if (existingDomain) {
      return res.status(409).json({
        success: false,
        message: "This email domain already exists.",
      });
    }

    const newDomain = await ApprovedEmailDomain.create({
      domain: normalizedDomain,
      authorityName: authorityName.trim(),
      createdBy: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Approved email domain added successfully.",
      domain: newDomain,
    });
  } catch (error) {
    console.error("Add email domain error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while adding email domain.",
    });
  }
};

// Get all approved email domains
const getEmailDomains = async (req, res) => {
  try {
    const domains = await ApprovedEmailDomain.find()
      .populate("createdBy", "fullName email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: domains.length,
      domains,
    });
  } catch (error) {
    console.error("Get email domains error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while retrieving email domains.",
    });
  }
};

// Activate or deactivate an email domain
const updateEmailDomainStatus = async (req, res) => {
  try {
    const { isActive } = req.body;

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false.",
      });
    }

    const domain = await ApprovedEmailDomain.findByIdAndUpdate(
      req.params.id,
      { isActive },
      { new: true, runValidators: true },
    );

    if (!domain) {
      return res.status(404).json({
        success: false,
        message: "Email domain not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Email domain status updated successfully.",
      domain,
    });
  } catch (error) {
    console.error("Update email domain error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while updating email domain.",
    });
  }
};

module.exports = {
  addEmailDomain,
  getEmailDomains,
  updateEmailDomainStatus,
};
