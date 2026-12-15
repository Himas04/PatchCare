const mongoose = require("mongoose");
const fs = require("fs/promises");
const axios = require("axios");
const FormData = require("form-data");
const Complaint = require("../models/Complaint");
const { findMatchingRoad } = require("../services/roadMatchingService");
const { findEligibleOfficers } = require("../services/officerSelectionService");

const Road = require("../models/Road");
const Authority = require("../models/Authority");
const Office = require("../models/Office");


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

    // Match the complaint GPS location with a registered road
    let roadMatch = {
      matched: false,
      message: "",
    };

    try {
      const matchingRoad = await findMatchingRoad(lng, lat);

      const authorityRecord = matchingRoad?.authority;
      const officeRecord = matchingRoad?.office;

      // Require an active authority and office before accepting the match
      const validMatch =
        matchingRoad &&
        authorityRecord &&
        officeRecord &&
        authorityRecord.isActive === true &&
        officeRecord.isActive === true &&
        String(officeRecord.authority) === String(authorityRecord._id);

      if (validMatch) {
        // Save the matched road and its verified database references
        complaint.roadId = matchingRoad._id;
        complaint.authorityId = authorityRecord._id;
        complaint.officeId = officeRecord._id;

        complaint.statusHistory[0].note = `Complaint submitted by citizen. GPS matched road: ${matchingRoad.roadCode}. Awaiting administrator review.`;

        roadMatch = {
          matched: true,
          message: "A registered road was matched successfully.",
          road: {
            id: matchingRoad._id,
            name: matchingRoad.name,
            roadCode: matchingRoad.roadCode,
            district: matchingRoad.district,
            authority: authorityRecord.name,
            office: officeRecord.name,
          },
        };
      } else {
        // No sufficiently verified road match: require manual verification
        complaint.status = "PENDING_AUTHORITY_VERIFICATION";

        complaint.statusHistory.push({
          status: "PENDING_AUTHORITY_VERIFICATION",
          updatedBy: null,
          note: "No suitable active road, authority and office match was found. Manual authority verification is required.",
        });

        roadMatch.message = "Manual authority verification is required.";
      }

      await complaint.save();
    } catch (routingError) {
      console.error("GPS road matching failed:", routingError.message);

      // Keep the complaint and send it for manual verification
      complaint.status = "PENDING_AUTHORITY_VERIFICATION";

      complaint.statusHistory.push({
        status: "PENDING_AUTHORITY_VERIFICATION",
        updatedBy: null,
        note: "GPS road matching could not be completed. Manual authority verification is required.",
      });

      await complaint.save();

      roadMatch.message =
        "Road matching could not be completed. Manual verification is required.";
    }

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
      roadMatch,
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

// @desc    Verify complaint road, authority and office
// @route   PATCH /api/admin/complaints/:id/verify-routing
// @access  Private (Administrator)

const verifyComplaintRouting = async (req, res) => {
  try {
    const { id } = req.params;
    const { roadId, authorityId, officeId } = req.body;

    // Validate IDs
    const ids = [id, roadId, authorityId, officeId];

    if (ids.some((value) => !mongoose.Types.ObjectId.isValid(value))) {
      return res.status(400).json({
        success: false,
        message: "One or more IDs are invalid.",
      });
    }

    // Find complaint
    const complaint = await Complaint.findById(id);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found.",
      });
    }

    // Only allow complaints awaiting routing verification
    if (
      ![
        "SUBMITTED",
        "PENDING_AUTHORITY_VERIFICATION",
        "PENDING_OFFICER_ASSIGNMENT",
      ].includes(complaint.status)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "This complaint cannot be routing-verified in its current status.",
      });
    }

    // Find active road, authority and office
    const road = await Road.findOne({
      _id: roadId,
      isActive: true,
    });

    const authority = await Authority.findOne({
      _id: authorityId,
      isActive: true,
    });

    const office = await Office.findOne({
      _id: officeId,
      isActive: true,
    });

    if (!road || !authority || !office) {
      return res.status(404).json({
        success: false,
        message: "Active road, authority or office not found.",
      });
    }

    // Verify relationships
    if (
      String(road.authority) !== String(authority._id) ||
      String(office.authority) !== String(authority._id) ||
      (road.office && String(road.office) !== String(office._id))
    ) {
      return res.status(400).json({
        success: false,
        message: "The selected road, authority and office do not match.",
      });
    }

    // Save verified routing information
    complaint.roadId = road._id;
    complaint.authorityId = authority._id;
    complaint.officeId = office._id;

    // Find eligible officers
    const eligibleOfficers = await findEligibleOfficers(complaint);

    if (eligibleOfficers.length > 0) {
      // Select officer with the lowest active workload
      const selectedOfficer = eligibleOfficers[0].officer;

      const assignmentDate = new Date();

      // Assign complaint
      complaint.assignedOfficer = selectedOfficer._id;
      complaint.assignedAt = assignmentDate;
      complaint.status = "ASSIGNED";

      // Initialise the 10-day escalation timer
      complaint.escalation.level = 0;
      complaint.escalation.lastQualifyingUpdateAt = assignmentDate;

      complaint.escalation.nextEscalationAt = new Date(
        assignmentDate.getTime() + 10 * 24 * 60 * 60 * 1000,
      );

      complaint.escalation.lastEscalatedAt = null;

      // Record assignment in status history
      complaint.statusHistory.push({
        status: "ASSIGNED",
        updatedBy: req.user.id,
        note: `Routing verified. Automatically assigned to ${
          selectedOfficer.fullName || selectedOfficer.email
        }. 10-day escalation timer started.`,
        updatedAt: assignmentDate,
      });
    } else {
      // No eligible officer: keep it for manual assignment
      complaint.assignedOfficer = null;
      complaint.assignedAt = null;
      complaint.status = "PENDING_OFFICER_ASSIGNMENT";

      complaint.statusHistory.push({
        status: "PENDING_OFFICER_ASSIGNMENT",
        updatedBy: req.user.id,
        note: "Routing verified, but no eligible officer was found. Manual officer assignment is required.",
        updatedAt: new Date(),
      });
    }

    // Save complaint
    await complaint.save();

    return res.status(200).json({
      success: true,
      message:
        eligibleOfficers.length > 0
          ? "Routing verified and officer automatically assigned. 10-day escalation timer started."
          : "Routing verified. No eligible officer found; manual assignment is required.",
      complaint,
      assignment: {
        automatic: eligibleOfficers.length > 0,
        assignedOfficer:
          eligibleOfficers.length > 0 ? eligibleOfficers[0].officer : null,
        eligibleOfficerCount: eligibleOfficers.length,
      },
    });
  } catch (error) {
    console.error("Verify complaint routing error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to verify complaint routing.",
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
  verifyComplaintRouting,
};
