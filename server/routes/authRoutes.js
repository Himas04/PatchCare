const express = require("express");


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
router.post("/register/officer", registerOfficer);

// Verify email address
router.get("/verify-email", verifyEmail);

// Login
router.post("/login", loginUser);

// Forgot password
router.post("/forgot-password", forgotPassword);

// Reset password
router.post("/reset-password", resetPassword);



module.exports = router;
