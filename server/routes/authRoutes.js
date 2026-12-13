const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");


const {
  registerUser,
  verifyEmail,
  loginUser,
  forgotPassword,
  resetPassword,
  registerOfficer
} = require("../controllers/authController");

const router = express.Router();

// Register a new citizen
router.post("/register", registerUser);

// Register a new officer (requires admin approval)
router.post("/register-officer", registerOfficer);


// Verify email address
router.get("/verify-email", verifyEmail);

// Login
router.post("/login", loginUser);

// Forgot password
router.post("/forgot-password", forgotPassword);

// Reset password
router.post("/reset-password", resetPassword);

// Temporary officer authentication test
router.get(
  "/officer-test",
  protect,
  authorize("officer"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Officer authentication successful.",
      user: req.user,
    });
  }
);

module.exports = router;
