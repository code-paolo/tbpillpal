require("./config/firebaseAdmin"); // Initialize Firebase Admin FIRST

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const dotenv = require("dotenv");
const authRoutes = require("./routes/auth.routes");
const treatmentPlanRoutes = require("./routes/treatment-plan.routes"); // Import treatment plan routes

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// Allow multiple origins for CORS
const allowedOrigins = [
  process.env.FRONTEND_URL || "http://localhost:5173",
  "https://tbpillpal.site",
  "http://127.0.0.1:5173 ",
];

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (like mobile apps or curl requests)
      if (!origin) return callback(null, true);

      // Check if the origin is in our allowedOrigins array
      const isAllowed = allowedOrigins.some((allowedOrigin) => {
        if (typeof allowedOrigin === "string") {
          return allowedOrigin === origin;
        } else if (allowedOrigin instanceof RegExp) {
          return allowedOrigin.test(origin);
        }
        return false;
      });

      if (isAllowed) {
        callback(null, true);
      } else {
        console.log(`Origin ${origin} not allowed by CORS`);
        callback(null, true); // Allow all origins in development
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(cookieParser());
app.use(express.json());

// Root route handler
app.get("/", (req, res) => {
  res.json({
    message: "Pilly API server is running. Use /api/health for status check.",
  });
});

// Simple health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "Server is running" });
});

app.use("/api/auth", authRoutes);
app.use("/api/treatment-plans", treatmentPlanRoutes); // Mount treatment plan routes

// For local development
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

// Export for Vercel
module.exports = app;
