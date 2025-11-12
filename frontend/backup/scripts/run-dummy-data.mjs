import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { runDummyDataGenerator } from "./generate-dummy-data.mjs";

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

// Load environment variables from .env file
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const envPath = resolve(__dirname, "../../.env");

debugLog(`Loading environment variables from: ${envPath}`);
const result = dotenv.config({ path: envPath });

if (result.error) {
  errorLog("Failed to load .env file", result.error);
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

// Initialize Firebase
debugLog("Initializing Firebase...");
const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY,
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.VITE_FIREBASE_APP_ID,
  measurementId: process.env.VITE_FIREBASE_MEASUREMENT_ID,
  databaseURL: process.env.VITE_FIREBASE_DATABASE_URL,
};

debugLog("Firebase configuration:", {
  ...firebaseConfig,
  apiKey: firebaseConfig.apiKey ? "***" : undefined,
});

try {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const auth = getAuth(app);

  debugLog("Firebase initialized successfully");
  debugLog("Firestore instance created");
  debugLog("Firebase Auth instance created");
} catch (error) {
  errorLog("Failed to initialize Firebase", error);
  process.exit(1);
}

console.log("Starting dummy data generation...");

// Add performance tracking
const startTime = Date.now();

runDummyDataGenerator()
  .then((result) => {
    const endTime = Date.now();
    const duration = (endTime - startTime) / 1000;

    console.log(
      `Dummy data generation completed successfully in ${duration.toFixed(
        2
      )} seconds!`
    );
    debugLog("Generation result summary:", {
      facilities: result.facilities?.length || 0,
      healthcareWorkers: result.healthcareWorkers?.length || 0,
      users: result.users?.length || 0,
      patients: result.patients?.length || 0,
    });

    process.exit(0);
  })
  .catch((error) => {
    errorLog("Failed to generate dummy data", error);
    process.exit(1);
  });
