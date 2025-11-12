import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";
import { getDatabase } from "firebase/database";
import { getAnalytics } from "firebase/analytics";

// Firebase configuration
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const storage = getStorage(app);
const rtdb = getDatabase(app);
const analytics = getAnalytics(app);

/**
 * IMPORTANT NOTE FOR PHONE AUTHENTICATION:
 *
 * If you're experiencing issues with Firebase Phone Authentication:
 * 1. Ensure that "127.0.0.1" (not just "localhost") is added to the
 *    Authorized Domains list in the Firebase Console (Authentication > Settings)
 * 2. Run the app using "127.0.0.1" instead of "localhost" (updated in vite.config.ts)
 *
 * Firebase auth can sometimes reject requests from 'localhost' but accept
 * those from '127.0.0.1' even though they point to the same place.
 */

export { db, auth, storage, rtdb, analytics };

export default app;
