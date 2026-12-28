const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Verify the token and check the latest user information
const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Please log in.",
      });
    }

    const token = authHeader.split(" ")[1];

    let decoded;

    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token.",
      });
    }

    // Find the latest user information in MongoDB
   const user = await User.findById(decoded.id).select(
     "role isActive officerVerificationStatus supervisor",
   );

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account not found.",
      });
    }

    // Check whether the account is active
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: "Your account has been deactivated.",
      });
    }

    // Check officer approval
    if (
      user.role === "officer" &&
      user.officerVerificationStatus !== "APPROVED"
    ) {
      return res.status(403).json({
        success: false,
        message: "Your officer account is not approved.",
      });
    }

    // Store current database user information
   req.user = {
     id: user._id.toString(),
     role: String(user.role).trim().toLowerCase(),
     supervisor: user.supervisor ? user.supervisor.toString() : null,
   };

    next();
  } catch (error) {
    console.error("Authentication error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Authentication failed due to a server error.",
    });
  }
};

// Check user permissions
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const userRole = String(req.user.role).trim().toLowerCase();

    const permittedRoles = allowedRoles.map((role) =>
      String(role).trim().toLowerCase(),
    );

    if (!permittedRoles.includes(userRole)) {
      console.log("Authorization failed:", {
        userRole,
        permittedRoles,
      });

      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
    }

    next();
  };
};

module.exports = { protect, authorize };
