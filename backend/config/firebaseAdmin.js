const admin = require("firebase-admin");
const path = require("path");

// Construct the absolute path to the service account key file
// Adjust the path calculation if necessary based on your final build/runtime structure
const serviceAccountPath = path.resolve(
  __dirname,
  "../pillpal2nd-a1hmj9-firebase-adminsdk-fbsvc-dadc6ab1ac.json"
);

try {
  // Check if already initialized
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccountPath),
      // Optional: databaseURL: 'https://your-project-id.firebaseio.com' // Replace if needed
    });
    console.log("Firebase Admin SDK initialized successfully.");
  } else {
    console.log("Firebase Admin SDK already initialized.");
  }
} catch (error) {
  console.error(
    "CRITICAL: Error initializing Firebase Admin SDK:",
    error.message
  );
  // Consider exiting
  // process.exit(1);
}

// Export Firestore instance and admin namespace
const db = admin.firestore();
const adminAuth = admin.auth();

module.exports = {
  admin,
  db,
  adminAuth,
};
