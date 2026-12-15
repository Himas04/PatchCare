const mongoose = require("mongoose");
const fs = require("fs/promises");
const path = require("path");

const Complaint = require("../models/Complaint");
const RepairEvidence = require("../models/RepairEvidence");

const submitRepairEvidence = async (req, res) => {
  let evidenceRecord = null;

  const uploadedFiles = [
    ...(req.files?.beforeImages || []),
    ...(req.files?.afterImages || []),
  ];

  try {
    const officerId = req.user._id || req.user.id;
    const { id } = req.params;
    const { repairDescription, completionDate } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    if (!repairDescription || !repairDescription.trim()) {
      return res.status(400).json({
        success: false,
        message: "Repair description is required.",
      });
    }

    const beforeImages = req.files?.beforeImages || [];
    const afterImages = req.files?.afterImages || [];

    if (beforeImages.length === 0 || afterImages.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one before image and one after image are required.",
      });
    }

    const parsedCompletionDate = new Date(completionDate);

    if (!completionDate || Number.isNaN(parsedCompletionDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "A valid completion date is required.",
      });
    }

    const complaint = await Complaint.findOne({
      _id: id,
      assignedOfficer: officerId,
    });

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Assigned complaint not found.",
      });
    }

    if (
      !["IN_PROGRESS", "COMPLETION_VERIFICATION"].includes(complaint.status)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Repair evidence can only be submitted for complaints that are IN_PROGRESS or awaiting additional evidence.",
      });
    }
    // Allow resubmission only when the supervisor requested more evidence
    if (complaint.status === "COMPLETION_VERIFICATION") {
      const previousEvidence = await RepairEvidence.findOne({
        complaint: complaint._id,
        officer: officerId,
      }).sort({ submittedAt: -1 });

      if (
        !previousEvidence ||
        previousEvidence.verificationStatus !== "MORE_EVIDENCE_REQUIRED"
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Additional evidence can only be submitted after a supervisor requests it.",
        });
      }
    }

    evidenceRecord = await RepairEvidence.create({
      complaint: complaint._id,
      officer: officerId,

      beforeImages: beforeImages.map((file) => ({
        url: `private://repair-evidence/${file.filename}`,
        storageKey: `repair-evidence/${file.filename}`,
      })),

      afterImages: afterImages.map((file) => ({
        url: `private://repair-evidence/${file.filename}`,
        storageKey: `repair-evidence/${file.filename}`,
      })),

      repairDescription: repairDescription.trim(),
      completionDate: parsedCompletionDate,
    });

    complaint.status = "COMPLETION_VERIFICATION";

    complaint.statusHistory.push({
      status: "COMPLETION_VERIFICATION",
      updatedBy: officerId,
      note: "Repair completion evidence submitted. Awaiting verification.",
    });

    complaint.escalation.lastQualifyingUpdateAt = new Date();
    complaint.escalation.nextEscalationAt = null;

    await complaint.save();

    return res.status(201).json({
      success: true,
      message: "Repair evidence submitted successfully. Awaiting verification.",
      evidence: evidenceRecord,
      complaint: {
        _id: complaint._id,
        complaintId: complaint.complaintId,
        status: complaint.status,
      },
    });
  } catch (error) {
    console.error("Submit repair evidence error:", error);

    if (evidenceRecord) {
      await RepairEvidence.findByIdAndDelete(evidenceRecord._id).catch(
        () => {},
      );
    }

    for (const file of uploadedFiles) {
      await fs.unlink(file.path).catch(() => {});
    }

    return res.status(500).json({
      success: false,
      message: "Failed to submit repair evidence.",
    });
  }
};



module.exports = { submitRepairEvidence };
