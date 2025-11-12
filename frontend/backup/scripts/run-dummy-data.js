// run-dummy-data.js
const dotenv = require("dotenv");
const path = require("path");
const { fileURLToPath } = require("url");
const { dirname } = require("path");
const { runDummyDataGenerator } = require("./generate-dummy-data.js");

// Debug mode flag - set to true for verbose logging
const DEBUG_MODE = true;

// Debug logging function
const debugLog = (message, data = null) => {
  if (DEBUG_MODE) {
    if (data) {
      console.log(`[DEBUG] ${message}`, data);
    } else {
      console.log(`[DEBUG] ${message}`);
    }
  }
};

// Error logging function
const errorLog = (message, error) => {
  console.error(`[ERROR] ${message}`);
  if (DEBUG_MODE && error) {
    console.error(error);
    if (error.stack) {
      console.error(`[ERROR] Stack trace: ${error.stack}`);
    }
  }
};

// Validate environment variables
const validateEnvironment = () => {
  debugLog("Validating environment variables...");

  const requiredEnvVars = [
    "VITE_FIREBASE_API_KEY",
    "VITE_FIREBASE_AUTH_DOMAIN",
    "VITE_FIREBASE_PROJECT_ID",
    "VITE_FIREBASE_STORAGE_BUCKET",
    "VITE_FIREBASE_MESSAGING_SENDER_ID",
    "VITE_FIREBASE_APP_ID",
  ];

  const missingVars = requiredEnvVars.filter(
    (varName) => !process.env[varName]
  );

  if (missingVars.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingVars.join(", ")}`
    );
  }

  debugLog("Environment validation successful");
};

// Main execution function
const main = async () => {
  try {
    console.log("Starting dummy data generation script...");

    // Load environment variables from .env file
    const envPath = path.resolve(__dirname, "../../.env");
    debugLog(`Loading environment variables from: ${envPath}`);

    const dotenvResult = dotenv.config({ path: envPath });

    if (dotenvResult.error) {
      errorLog("Failed to load .env file", dotenvResult.error);
      process.exit(1);
    } else {
      debugLog("Environment variables loaded successfully");
    }

    // Validate environment variables
    try {
      validateEnvironment();
    } catch (error) {
      errorLog("Environment validation failed", error);
      process.exit(1);
    }

    // Add performance tracking
    const startTime = Date.now();

    // Run the dummy data generator
    console.log("Running dummy data generator...");
    const generatorResult = await runDummyDataGenerator();

    const endTime = Date.now();
    const duration = (endTime - startTime) / 1000;

    console.log(
      `Dummy data generation completed successfully in ${duration.toFixed(
        2
      )} seconds!`
    );
    debugLog("Generation result summary:", {
      facilities: generatorResult.facilities?.length || 0,
      healthcareWorkers: generatorResult.healthcareWorkers?.length || 0,
      users: generatorResult.users?.length || 0,
      patients: generatorResult.patients?.length || 0,
    });

    // Check for errors
    if (generatorResult.errors) {
      const totalErrors = Object.values(generatorResult.errors).reduce(
        (sum, arr) => sum + arr.length,
        0
      );
      if (totalErrors > 0) {
        console.warn(
          `Generation completed with ${totalErrors} errors. Check debug logs for details.`
        );
      }
    }

    process.exit(0);
  } catch (error) {
    errorLog("Critical error in dummy data generation script", error);
    process.exit(1);
  }
};

// Execute the main function
main();
