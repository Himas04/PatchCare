const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const OfficerProfile = require("../models/OfficerProfile");
const ApprovedEmailDomain = require("../models/ApprovedEmailDomain");

// ==========================================
// EMAIL TRANSPORTER
// ==========================================

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// ==========================================
// GENERATE JWT
// ==========================================

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "1d",
    },
  );
};

// ==========================================
// SEND VERIFICATION EMAIL
// ==========================================

const sendVerificationEmail = async (user, token) => {
  const backendUrl = process.env.BACKEND_URL || process.env.API_BASE_URL;

  if (
    !backendUrl ||
    !process.env.EMAIL_FROM ||
    !process.env.SMTP_HOST ||
    !process.env.SMTP_USER ||
    !process.env.SMTP_PASS
  ) {
    throw new Error("Email configuration is incomplete.");
  }

  const verificationUrl =
    `${backendUrl}/api/auth/verify-email` +
    `?token=${token}&email=${encodeURIComponent(user.email)}`;

  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to: user.email,
    subject: "Verify Your PathCare Account",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
        <h2>Welcome to PathCare!</h2>

        <p>Thank you for registering.</p>

        <p>Please click the button below to verify your email address.</p>

        <a href="${verificationUrl}"
           style="display:inline-block;
           padding:12px 20px;
           background-color:#7c263f;
           color:white;
           text-decoration:none;
           border-radius:5px;">
           Verify Email
        </a>

        <p>This verification link expires in 15 minutes.</p>

        <p>If you did not create this account, please ignore this email.</p>
      </div>
    `,
  });
};

// ==========================================
// REGISTER USER
// ==========================================

const registerUser = async (req, res) => {
  try {
    const { fullName, email, password, phone } = req.body;

    if (
      !fullName ||
      typeof fullName !== "string" ||
      !email ||
      typeof email !== "string" ||
      !password ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Full name, email and password are required.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const verificationToken = crypto.randomBytes(32).toString("hex");

    const hashedVerificationToken = crypto
      .createHash("sha256")
      .update(verificationToken)
      .digest("hex");

    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      phone,
      role: "citizen",
      isEmailVerified: false,
      emailVerificationToken: hashedVerificationToken,
      emailVerificationExpires: Date.now() + 15 * 60 * 1000,
    });

    try {
      await sendVerificationEmail(user, verificationToken);
    } catch (emailError) {
      console.error("Verification email error:", emailError.message);

      return res.status(503).json({
        success: false,
        accountCreated: true,
        message:
          "Your account was created, but the verification email could not be sent. Please request a new verification email.",
      });
    }

    return res.status(201).json({
      success: true,
      message:
        "Registration successful. Please check your email to verify your account before logging in.",
    });
  } catch (error) {
    console.error("Registration error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Registration failed. Please try again.",
    });
  }
};


const verifyEmail = async (req, res) => {
  try {
    // Get token from query parameter
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Email verification token is required.",
      });
    }

    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    const user = await User.findOne({
      emailVerificationToken: hashedToken,
      emailVerificationExpires: { $gt: Date.now() },
    }).select("+emailVerificationToken +emailVerificationExpires");

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired verification link.",
      });
    }

    // Verify email
    user.isEmailVerified = true;

    // Move officer to administrator approval
    if (user.role === "officer") {
      user.officerVerificationStatus = "PENDING_APPROVAL";
    }

    // Clear verification token
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;

    await user.save();

    return res.status(200).json({
      success: true,
      message:
        user.role === "officer"
          ? "Email verified successfully. Your account is waiting for administrator approval."
          : "Email verified successfully.",
    });
  } catch (error) {
    console.error("Email verification error:", error);

    return res.status(500).json({
      success: false,
      message: "Email verification failed. Please try again.",
    });
  }
};

// ==========================================
// LOGIN USER
// ==========================================

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      !email ||
      typeof email !== "string" ||
      !password ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account has been deactivated.",
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (!user.isEmailVerified) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before logging in.",
      });
    }
    
    // Check officer administrator approval
    if (user.role === "officer") {
      if (user.officerVerificationStatus === "PENDING_APPROVAL") {
        return res.status(403).json({
          success: false,
          message: "Your account is waiting for administrator approval.",
        });
      }

      if (user.officerVerificationStatus === "REJECTED") {
        return res.status(403).json({
          success: false,
          message:
            "Your officer registration was not approved. Please contact the administrator.",
        });
      }

      if (user.officerVerificationStatus !== "APPROVED") {
        return res.status(403).json({
          success: false,
          message: "Your officer account is not approved for login.",
        });
      }
    }

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Login failed. Please try again.",
    });
  }
};

// ==========================================
// FORGOT PASSWORD
// ==========================================

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Please provide your email address.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const responseMessage =
      "If an account exists with this email, a password reset token will be sent.";

    const user = await User.findOne({
      email: normalizedEmail,
    });

    // Do not reveal whether the account exists.
    if (!user) {
      return res.status(200).json({
        success: true,
        message: responseMessage,
      });
    }

    // Generate secure reset token.
    const resetToken = crypto.randomBytes(32).toString("hex");

    // Store only the hashed token in MongoDB.
    user.passwordResetToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    // Token expires after 15 minutes.
    user.passwordResetExpires = Date.now() + 15 * 60 * 1000;

    await user.save();

    // Send reset token through email for backend testing.
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: user.email,
      subject: "PathCare Password Reset",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
          <h2>PathCare Password Reset</h2>

          <p>You requested to reset your PathCare password.</p>

          <p>Copy the following reset token and use it in Postman:</p>

          <p style="word-break: break-all;">
            <strong>${resetToken}</strong>
          </p>

          <p>This token expires in 15 minutes.</p>

          <p>If you did not request this, please ignore this email.</p>
        </div>
      `,
    });

    return res.status(200).json({
      success: true,
      message: responseMessage,
    });
  } catch (error) {
    console.error("Forgot password error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to process your request. Please try again later.",
    });
  }
};

// ==========================================
// RESET PASSWORD
// ==========================================

const resetPassword = async (req, res) => {
  try {
    const { token } = req.query;
    const { password } = req.body;

    if (
      !token ||
      typeof token !== "string" ||
      !password ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Token and new password are required.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    // Hash the token received from the request.
    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    // Find user with a valid, unexpired reset token.
    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: Date.now() },
    }).select("+passwordResetToken +passwordResetExpires");

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Password reset link is invalid or expired.",
      });
    }

    // Hash the new password.
    user.password = await bcrypt.hash(password, 12);

    // Clear reset token after successful reset.
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password has been reset successfully. Please log in.",
    });
  } catch (error) {
    console.error("Reset password error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to reset password. Please try again.",
    });
  }
};

// ==========================================
// REGISTER OFFICER
// ==========================================


const registerOfficer = async (req, res) => {
  try {
    const {
      fullName,
      email,
      password,
      phone,
      employeeId,
      authorityName,
      officeName,
      positionTitle,
      assignedAreas,
    } = req.body;

    // Validate required fields
    if (
      !fullName ||
      typeof fullName !== "string" ||
      !email ||
      typeof email !== "string" ||
      !password ||
      typeof password !== "string" ||
      !employeeId ||
      !authorityName ||
      !officeName ||
      !positionTitle
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required officer details.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    // Normalize and validate email
    const normalizedEmail = email.trim().toLowerCase();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    const emailDomain = normalizedEmail.split("@")[1];

    // Check approved organisation domain
    const approvedDomain = await ApprovedEmailDomain.findOne({
      domain: emailDomain,
      isActive: true,
    });

    let emailDomainStatus = "MANUAL_REVIEW";

    if (approvedDomain) {
      // Verify that the domain belongs to the selected authority
      if (
        approvedDomain.authorityName.trim().toLowerCase() !==
        authorityName.trim().toLowerCase()
      ) {
        return res.status(400).json({
          success: false,
          message: "The email domain does not match the selected authority.",
        });
      }

      emailDomainStatus = "APPROVED_ORGANISATION";
    }

    // Check existing email
    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    // Generate secure password and verification token
    const hashedPassword = await bcrypt.hash(password, 12);

    const verificationToken = crypto.randomBytes(32).toString("hex");

    const hashedVerificationToken = crypto
      .createHash("sha256")
      .update(verificationToken)
      .digest("hex");

    // Create officer account
    const officer = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      phone,
      role: "officer",
      isEmailVerified: false,
      officerVerificationStatus: "PENDING_EMAIL",
      emailVerificationToken: hashedVerificationToken,
      emailVerificationExpires: Date.now() + 15 * 60 * 1000,
    });

    try {
      // Create officer employment profile
      await OfficerProfile.create({
        user: officer._id,
        employeeId: employeeId.trim(),
        authorityName: authorityName.trim(),
        officeName: officeName.trim(),
        positionTitle: positionTitle.trim(),
        assignedAreas: Array.isArray(assignedAreas) ? assignedAreas : [],
        emailDomainStatus,
      });

      // Send email verification link
      await sendVerificationEmail(officer, verificationToken);
    } catch (error) {
      await OfficerProfile.deleteOne({ user: officer._id });
      await User.deleteOne({ _id: officer._id });
      throw error;
    }

    return res.status(201).json({
      success: true,
      message:
        "Officer registration successful. Please verify your email. Your account will require administrator approval.",
    });
  } catch (error) {
    console.error("Officer registration error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This email or employee ID is already registered.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Officer registration failed. Please try again.",
    });
  }
};


// ==========================================
// EXPORT CONTROLLERS
// ==========================================

module.exports = {
  registerUser,
  verifyEmail,
  loginUser,
  forgotPassword,
  resetPassword,
  registerOfficer
};
