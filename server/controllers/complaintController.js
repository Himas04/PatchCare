const Complaint = require("../models/Complaint");
const fs = require("fs/promises");
const axios = require("axios");
const FormData = require("form-data");

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

// Remove all uploaded images
const removeUploadedFiles = async (files = []) => {
  for (const file of files) {
    if (file?.path) {
      try {
        await fs.unlink(file.path);
      } catch (error) {
        console.error("Failed to remove uploaded image:", error.message);
      }
    }
  }
};

// Send one image to FastAPI for analysis
const analyseComplaintImage = async (file) => {
  const imageBuffer = await fs.readFile(file.path);

  const formData = new FormData();

  formData.append("file", imageBuffer, {
    filename: file.originalname,
    contentType: file.mimetype,
  });

  const response = await axios.post(`${AI_SERVICE_URL}/predict`, formData, {
    headers: formData.getHeaders(),
    maxBodyLength: 10 * 1024 * 1024,
    timeout: 120000,
  });

  return response.data;
};

// @desc    Submit a road damage complaint
// @route   POST /api/complaints
// @access  Private (Citizen)
const createComplaint = async (req, res) => {
  let complaint = null;

  try {
    const { description, latitude, longitude, address, roadName } = req.body;

    const uploadedFiles = req.files || [];

    // Validate description
    if (typeof description !== "string" || !description.trim()) {
      await removeUploadedFiles(uploadedFiles);

      return res.status(400).json({
        success: false,
        message: "Complaint description is required.",
      });
    }

    // Validate uploaded images
    if (uploadedFiles.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please upload at least one road damage image.",
      });
    }

    // Validate GPS coordinates
    if (
      latitude === undefined ||
      longitude === undefined ||
      latitude === "" ||
      longitude === ""
    ) {
      await removeUploadedFiles(uploadedFiles);

      return res.status(400).json({
        success: false,
        message: "GPS coordinates are required.",
      });
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      await removeUploadedFiles(uploadedFiles);

      return res.status(400).json({
        success: false,
        message: "Invalid GPS coordinates.",
      });
    }

    // Prepare image information for MongoDB
    const complaintImages = uploadedFiles.map((file) => {
      const storageKey = `complaints/${file.filename}`;

      return {
        url: `private://${storageKey}`,
        storageKey,
      };
    });

    // Create complaint before AI analysis
    // This ensures the complaint is retained even if AI is unavailable.
    complaint = await Complaint.create({
      citizen: req.user.id,
      description: description.trim(),

      // Store all uploaded images
      images: complaintImages,

      // Keep the first image in the legacy field for compatibility
      image: complaintImages[0],

      location: {
        type: "Point",
        coordinates: [lng, lat],
        address: address || "",
        roadName: roadName || "",
      },

      status: "SUBMITTED",

      statusHistory: [
        {
          status: "SUBMITTED",
          updatedBy: req.user.id,
          note: "Complaint submitted by citizen.",
        },
      ],
    });

    // Analyse each uploaded image sequentially
    const allDetections = [];
    const imageResults = [];

    let aiFailed = false;
    let manualReviewRequired = false;

    for (let imageIndex = 0; imageIndex < uploadedFiles.length; imageIndex++) {
      const file = uploadedFiles[imageIndex];

      try {
        const prediction = await analyseComplaintImage(file);

        const detections = Array.isArray(prediction.detections)
          ? prediction.detections
          : [];

        // Keep detections linked to their original image
        detections.forEach((detection) => {
          allDetections.push({
            imageIndex,
            classId: detection.class_id,
            className: detection.class_name,
            confidence: detection.confidence,
            bbox: detection.bbox,
          });
        });

        const imageNeedsReview =
          prediction.human_review_required === true ||
          prediction.status === "review_required" ||
          prediction.status === "unsuitable_image";

        if (imageNeedsReview) {
          manualReviewRequired = true;
        }

        imageResults.push({
          imageIndex,
          status: prediction.status,
          message: prediction.message || "",
          imageSuitability: prediction.image_suitability || null,
          detectionCount: prediction.detection_count ?? detections.length,
          humanReviewRequired: prediction.human_review_required ?? true,
        });
      } catch (aiError) {
        console.error(
          `AI analysis failed for image ${imageIndex + 1}:`,
          aiError.message,
        );

        aiFailed = true;
        manualReviewRequired = true;

        // Continue analysing the remaining images
        imageResults.push({
          imageIndex,
          status: "analysis_failed",
          message: "AI analysis failed. Manual review is required.",
          imageSuitability: null,
          detectionCount: 0,
          humanReviewRequired: true,
        });
      }
    }

    // Find the highest-confidence detection across all images
    const bestDetection = allDetections.reduce(
      (best, current) =>
        !best || current.confidence > best.confidence ? current : best,
      null,
    );

    // Determine the overall AI analysis status
    let overallAIStatus = "COMPLETED";

    if (aiFailed && allDetections.length === 0) {
      overallAIStatus = "FAILED";
    } else if (aiFailed || manualReviewRequired) {
      overallAIStatus = "REVIEW_REQUIRED";
    }

    // Save combined AI results
    complaint.aiDetection = {
      status: overallAIStatus,
      predictedClass: bestDetection?.className || null,
      confidence: bestDetection?.confidence ?? null,
      modelVersion: null,
      boundingBoxes: allDetections,
      humanReviewRequired: manualReviewRequired,
    };

    await complaint.save();

    console.log(`AI analysis completed for ${complaint.complaintId}`);

    // Prepare warning if any image could not be analysed
    const aiWarning = aiFailed
      ? "Your complaint was submitted, but some images could not be analysed. Manual review is required."
      : manualReviewRequired
        ? "Your complaint was submitted. Manual review is required for one or more images."
        : null;

    // Return complaint and per-image AI results
    return res.status(201).json({
      success: true,
      message: "Road damage complaint submitted successfully.",
      aiWarning,
      imageResults,
      complaint,
    });
  } catch (error) {
    console.error("Create complaint error:", error);

    // Remove uploaded images only if complaint creation failed
    if (!complaint) {
      await removeUploadedFiles(req.files || []);
    }

    return res.status(500).json({
      success: false,
      message: "Failed to submit complaint.",
    });
  }
};

// @desc    Get complaints submitted by the logged-in citizen
// @route   GET /api/complaints/my-complaints
// @access  Private (Citizen)
const getMyComplaints = async (req, res) => {
  try {
    const complaints = await Complaint.find({
      citizen: req.user.id,
    })
      .select(
        "complaintId description damageType images image location aiDetection status statusHistory createdAt updatedAt",
      )
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    console.error("Get my complaints error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve your complaints.",
    });
  }
};

// @desc    Get a specific complaint by ID for the logged-in citizen
// @route   GET /api/complaints/:id
// @access  Private (Citizen)
const getComplaintById = async (req, res) => {
  try {
    const complaint = await Complaint.findOne({
      _id: req.params.id,
      citizen: req.user.id,
    }).lean();

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found.",
      });
    }

    return res.status(200).json({
      success: true,
      complaint,
    });
  } catch (error) {
    console.error("Get complaint by ID error:", error);

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve complaint.",
    });
  }
};

// @desc    Get a specific complaint by ID for admin
// @route   GET /api/admin/complaints/:id
// @access  Private (Administrator)
const getComplaintByIdForAdmin = async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id)
      .populate("citizen", "name email")
      .lean();

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found.",
      });
    }

    return res.status(200).json({
      success: true,
      complaint,
    });
  } catch (error) {
    console.error("Admin get complaint by ID error:", error);

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve complaint.",
    });
  }
};

// @desc    Get all complaints for admin review
// @route   GET /api/admin/complaints
// @access  Private (Admin)
const getAllComplaintsForAdmin = async (req, res) => {
  try {
    const complaints = await Complaint.find()
      .populate("citizen", "name email")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    console.error("Admin get all complaints error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve complaints.",
    });
  }
};

// @desc    Approve a complaint for authority verification
// @route   PATCH /api/admin/complaints/:id/approve
// @access  Private (Administrator)
const approveComplaint = async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found.",
      });
    }

    if (complaint.status !== "SUBMITTED") {
      return res.status(400).json({
        success: false,
        message: "Only submitted complaints can be approved.",
      });
    }

    complaint.status = "PENDING_AUTHORITY_VERIFICATION";

    complaint.statusHistory.push({
      status: "PENDING_AUTHORITY_VERIFICATION",
      updatedBy: req.user.id,
      note: "Complaint approved by administrator for authority verification.",
      updatedAt: new Date(),
    });

    await complaint.save();

    return res.status(200).json({
      success: true,
      message: "Complaint approved for authority verification.",
      complaint,
    });
  } catch (error) {
    console.error("Approve complaint error:", error);

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to approve complaint.",
    });
  }
};

// @desc    Reject a complaint
// @route   PATCH /api/admin/complaints/:id/reject
// @access  Private (Administrator)
const rejectComplaint = async (req, res) => {
  try {
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required.",
      });
    }

    const complaint = await Complaint.findById(req.params.id);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found.",
      });
    }

    if (complaint.status !== "SUBMITTED") {
      return res.status(400).json({
        success: false,
        message: "Only submitted complaints can be rejected.",
      });
    }

    complaint.status = "REJECTED";

    complaint.statusHistory.push({
      status: "REJECTED",
      updatedBy: req.user.id,
      note: reason.trim(),
      updatedAt: new Date(),
    });

    await complaint.save();

    return res.status(200).json({
      success: true,
      message: "Complaint rejected successfully.",
      complaint,
    });
  } catch (error) {
    console.error("Reject complaint error:", error);

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to reject complaint.",
    });
  }
};

module.exports = {
  createComplaint,
  getMyComplaints,
  getComplaintById,
  getAllComplaintsForAdmin,
  getComplaintByIdForAdmin,
  approveComplaint,
  rejectComplaint,
};
