const express = require("express");
const multer = require("multer");
const axios = require("axios");
const FormData = require("form-data");

const router = express.Router();

// Upload configuration
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB per image
    files: 5, // Maximum 5 images
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png"];

    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error("Only JPG and PNG images are allowed."));
    }

    cb(null, true);
  },
});

// AI service URL
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

// POST /api/ai/predict
router.post("/predict", upload.array("files", 5), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please upload at least one image.",
      });
    }

    const results = [];

    // Process each uploaded image
    for (const file of req.files) {
      try {
        // Forward one image to FastAPI
        const formData = new FormData();

        formData.append("file", file.buffer, {
          filename: file.originalname,
          contentType: file.mimetype,
        });

        const aiResponse = await axios.post(
          `${AI_SERVICE_URL}/predict`,
          formData,
          {
            headers: {
              ...formData.getHeaders(),
            },
            maxBodyLength: 10 * 1024 * 1024,
            timeout: 120000,
          },
        );

        const prediction = aiResponse.data;

        // Handle unsuitable images
        if (prediction.status === "unsuitable_image") {
          results.push({
            filename: file.originalname,
            status: "unsuitable_image",
            message: prediction.message,
            image_suitability: prediction.image_suitability,
            human_review_required: false,
          });

          continue;
        }

        // Handle uncertain images or AI errors
        if (prediction.status === "review_required") {
          results.push({
            filename: file.originalname,
            status: "review_required",
            message: prediction.message,
            image_suitability: prediction.image_suitability,
            human_review_required: true,
          });

          continue;
        }

        // Validate AI response
        if (!Array.isArray(prediction.detections)) {
          throw new Error("Invalid AI prediction response.");
        }

        // Handle road damage detection
        const detections = prediction.detections;
        const hasDamage = detections.length > 0;

        results.push({
          filename: file.originalname,
          status: hasDamage ? "damage_detected" : "no_damage_detected",
          message: prediction.message,
          image_suitability: prediction.image_suitability,
          result: prediction,
          human_review_required: true,
        });
      } catch (error) {
        console.error(
          `AI prediction failed for ${file.originalname}:`,
          error.message,
        );

        results.push({
          filename: file.originalname,
          status: "review_required",
          message: "Unable to analyse this image. Please try again.",
          human_review_required: true,
        });
      }
    }

    // Final response
    return res.status(200).json({
      success: true,
      total_images: req.files.length,
      results,
    });
  } catch (error) {
    console.error("AI route error:", error.message);

    return res.status(500).json({
      success: false,
      message: "An error occurred while processing the images.",
    });
  }
});

// Multer and upload error handling
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        success: false,
        message: "Each image must be smaller than 5 MB.",
      });
    }

    if (error.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({
        success: false,
        message: "You can upload a maximum of 5 images.",
      });
    }

    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  if (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Image upload failed.",
    });
  }

  next();
});

module.exports = router;
