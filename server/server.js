const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");
const aiRoutes = require("./routes/aiRoutes");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const complaintRoutes = require("./routes/complaintRoutes");
const officerRoutes = require("./routes/officerRoutes");
const supervisorRoutes = require("./routes/supervisorRoutes");
const roadRoutes = require("./routes/roadRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

const { startEscalationService } = require("./services/escalationService");


const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// AI routes
app.use("/api/ai", aiRoutes);

// Auth routes
app.use("/api/auth", authRoutes);

// Admin routes
app.use("/api/admin", adminRoutes);

// Complaint routes
app.use("/api/complaints", complaintRoutes);

// Officer routes
app.use("/api/officers", officerRoutes)

// Supervisor routes
app.use("/api/supervisors", supervisorRoutes);

// Road routes
app.use("/api/roads", roadRoutes);

// Notification routes
app.use("/api/notifications", notificationRoutes);

// Health check
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "PathCare backend is running",
  });
});

// Start server after MongoDB connects
const startServer = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    // Start automatic complaint escalation service
    startEscalationService();

    // Start Express server
    app.listen(PORT, () => {
      console.log(`PathCare backend running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start PathCare backend:", error.message);
    process.exit(1);
  }
};

startServer();
