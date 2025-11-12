"use strict";
import { faker } from "@faker-js/faker";
import { addDoc, collection, doc, setDoc, Timestamp } from "firebase/firestore";
import { db } from "../config/firebase.mjs";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "../config/firebase.mjs";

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

// Helper function to generate a random item from an array
const randomItem = (arr) => {
  if (!arr || arr.length === 0) {
    errorLog("randomItem called with empty or invalid array");
    return null;
  }
  return arr[Math.floor(Math.random() * arr.length)];
};

// Helper function to generate a random date within a range
const randomDate = (start, end) => {
  if (!(start instanceof Date) || !(end instanceof Date)) {
    errorLog("randomDate called with invalid date parameters", { start, end });
    return new Date(); // Return current date as fallback
  }
  return new Date(
    start.getTime() + Math.random() * (end.getTime() - start.getTime())
  );
};

// Helper function to generate a TB code
const generateTbCode = () => {
  const code = `TB${faker.number.int({ min: 10000, max: 99999 })}`;
  debugLog(`Generated TB code: ${code}`);
  return code;
};

// Validate user data before saving
const validateUserData = (userData) => {
  const requiredFields = [
    "first_name",
    "last_name",
    "email_address",
    "sex",
    "birth_date",
    "contact_number",
    "user_type",
  ];

  const missingFields = requiredFields.filter((field) => !userData[field]);

  if (missingFields.length > 0) {
    throw new Error(
      `User data missing required fields: ${missingFields.join(", ")}`
    );
  }

  return true;
};

// Generate dummy data for users and patients
const generateUsersAndPatients = async (count) => {
  debugLog(`Starting generation of ${count} users and patients`);
  const users = [];
  const patients = [];
  const errors = [];

  for (let i = 0; i < count; i++) {
    try {
      debugLog(`Generating user and patient ${i + 1}/${count}`);

      // Generate user data
      const firstName = faker.person.firstName();
      const lastName = faker.person.lastName();
      const email = faker.internet.email({ firstName, lastName });
      const password = faker.internet.password({ length: 10 });

      debugLog(`Creating Firebase auth user: ${email}`);

      // Create Firebase auth user
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
      const uid = userCredential.user.uid;
      debugLog(`Firebase auth user created with UID: ${uid}`);

      // Create user document
      const userData = {
        first_name: firstName,
        middle_name: faker.person.middleName(),
        last_name: lastName,
        suffix: faker.helpers.arrayElement(["", "Jr.", "Sr.", "III", "IV"]),
        sex: faker.helpers.arrayElement(["male", "female", "other"]),
        birth_date: faker.date.past({ years: 70 }),
        email_address: email,
        contact_number: faker.phone.number(),
        house_no: faker.number.int({ min: 1, max: 999 }).toString(),
        street: faker.location.street(),
        barangay: faker.location.county(),
        city: faker.location.city(),
        province: faker.location.state(),
        user_type: "patient",
        created_at: Timestamp.now(),
        updated_at: Timestamp.now(),
      };

      // Validate user data
      validateUserData(userData);

      // Add to Firestore
      debugLog(`Creating user document in Firestore for UID: ${uid}`);
      const userRef = doc(db, "users", uid);
      await setDoc(userRef, userData);
      debugLog(`User document created successfully`);

      // Create patient document
      const tbCode = generateTbCode();
      const patientData = {
        user_ref: userRef,
        patient_type: faker.helpers.arrayElement([
          "new",
          "returning",
          "referred",
        ]),
        tb_code: tbCode,
        experience: faker.number.int({ min: 0, max: 1000 }),
        created_at: Timestamp.now(),
        updated_at: Timestamp.now(),
      };

      // Add to Firestore
      debugLog(`Creating patient document with TB code: ${tbCode}`);
      const patientRef = await addDoc(collection(db, "patients"), patientData);
      debugLog(`Patient document created with ID: ${patientRef.id}`);

      // Store references
      users.push({ id: uid, ...userData });
      patients.push({ id: patientRef.id, ...patientData });

      console.log(
        `Created user and patient: ${firstName} ${lastName} (${tbCode})`
      );
    } catch (error) {
      errorLog(`Error creating user and patient ${i + 1}/${count}`, error);
      errors.push({ index: i, error: error.message });
    }
  }

  debugLog(
    `Completed generation of users and patients. Success: ${users.length}/${count}, Errors: ${errors.length}`
  );
  if (errors.length > 0) {
    debugLog("Errors encountered during generation:", errors);
  }

  return { users, patients, errors };
};

// Generate dummy data for healthcare workers
const generateHealthcareWorkers = async (count) => {
  debugLog(`Starting generation of ${count} healthcare workers`);
  const healthcareWorkers = [];
  const errors = [];

  for (let i = 0; i < count; i++) {
    try {
      debugLog(`Generating healthcare worker ${i + 1}/${count}`);

      // Generate user data
      const firstName = faker.person.firstName();
      const lastName = faker.person.lastName();
      const email = faker.internet.email({ firstName, lastName });
      const password = faker.internet.password({ length: 10 });

      debugLog(`Creating Firebase auth user for healthcare worker: ${email}`);

      // Create Firebase auth user
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
      const uid = userCredential.user.uid;
      debugLog(`Firebase auth user created with UID: ${uid}`);

      // Create user document
      const userData = {
        first_name: firstName,
        middle_name: faker.person.middleName(),
        last_name: lastName,
        suffix: faker.helpers.arrayElement(["", "Jr.", "Sr.", "III", "IV"]),
        sex: faker.helpers.arrayElement(["male", "female", "other"]),
        birth_date: faker.date.past({ years: 70 }),
        email_address: email,
        contact_number: faker.phone.number(),
        house_no: faker.number.int({ min: 1, max: 999 }).toString(),
        street: faker.location.street(),
        barangay: faker.location.county(),
        city: faker.location.city(),
        province: faker.location.state(),
        user_type: "healthcare_worker",
        created_at: Timestamp.now(),
        updated_at: Timestamp.now(),
      };

      // Validate user data
      validateUserData(userData);

      // Add to Firestore
      debugLog(
        `Creating user document in Firestore for healthcare worker UID: ${uid}`
      );
      const userRef = doc(db, "users", uid);
      await setDoc(userRef, userData);
      debugLog(`Healthcare worker user document created successfully`);

      // Create healthcare worker document
      const healthcareWorkerData = {
        user_ref: userRef,
        facility_ref: doc(db, "facilities", faker.string.uuid()),
        created_at: Timestamp.now(),
        updated_at: Timestamp.now(),
      };

      // Add to Firestore
      debugLog(`Creating healthcare worker document`);
      const workerRef = await addDoc(
        collection(db, "healthcare_workers"),
        healthcareWorkerData
      );
      debugLog(`Healthcare worker document created with ID: ${workerRef.id}`);

      // Store reference
      healthcareWorkers.push({ id: workerRef.id, ...healthcareWorkerData });

      console.log(`Created healthcare worker: ${firstName} ${lastName}`);
    } catch (error) {
      errorLog(`Error creating healthcare worker ${i + 1}/${count}`, error);
      errors.push({ index: i, error: error.message });
    }
  }

  debugLog(
    `Completed generation of healthcare workers. Success: ${healthcareWorkers.length}/${count}, Errors: ${errors.length}`
  );
  if (errors.length > 0) {
    debugLog("Errors encountered during generation:", errors);
  }

  return { healthcareWorkers, errors };
};

// Generate dummy data for facilities
const generateFacilities = async (count) => {
  debugLog(`Starting generation of ${count} facilities`);
  const facilities = [];
  const errors = [];

  for (let i = 0; i < count; i++) {
    try {
      debugLog(`Generating facility ${i + 1}/${count}`);

      const facility = {
        name: faker.company.name(),
        address: faker.location.streetAddress(),
        city: faker.location.city(),
        province: faker.location.state(),
        contact_number: faker.phone.number(),
      };

      // Add to Firestore
      debugLog(`Creating facility document: ${facility.name}`);
      const facilityRef = await addDoc(collection(db, "facilities"), facility);
      debugLog(`Facility document created with ID: ${facilityRef.id}`);

      facilities.push({ id: facilityRef.id, ...facility });
    } catch (error) {
      errorLog(`Error creating facility ${i + 1}/${count}`, error);
      errors.push({ index: i, error: error.message });
    }
  }

  debugLog(
    `Completed generation of facilities. Success: ${facilities.length}/${count}, Errors: ${errors.length}`
  );
  if (errors.length > 0) {
    debugLog("Errors encountered during generation:", errors);
  }

  return { facilities, errors };
};

// Main function to run the dummy data generation
export const runDummyDataGenerator = async () => {
  debugLog("Starting dummy data generation process");
  const startTime = Date.now();

  try {
    // Check Firebase connection
    debugLog("Verifying Firebase connection...");
    if (!db) {
      throw new Error("Firestore database instance is not initialized");
    }
    if (!auth) {
      throw new Error("Firebase Auth instance is not initialized");
    }
    debugLog("Firebase connection verified");

    console.log("Generating facilities...");
    const { facilities, errors: facilityErrors } = await generateFacilities(5);
    debugLog(
      `Generated ${facilities.length} facilities with ${facilityErrors.length} errors`
    );

    console.log("Generating healthcare workers...");
    const { healthcareWorkers, errors: workerErrors } =
      await generateHealthcareWorkers(10);
    debugLog(
      `Generated ${healthcareWorkers.length} healthcare workers with ${workerErrors.length} errors`
    );

    console.log("Generating users and patients...");
    const {
      users,
      patients,
      errors: userErrors,
    } = await generateUsersAndPatients(20);
    debugLog(
      `Generated ${users.length} users and ${patients.length} patients with ${userErrors.length} errors`
    );

    const endTime = Date.now();
    const duration = (endTime - startTime) / 1000;
    debugLog(`Total generation time: ${duration.toFixed(2)} seconds`);

    // Summary of errors
    const totalErrors =
      facilityErrors.length + workerErrors.length + userErrors.length;
    if (totalErrors > 0) {
      console.warn(
        `Generation completed with ${totalErrors} errors. Check debug logs for details.`
      );
    }

    return {
      facilities,
      healthcareWorkers,
      users,
      patients,
      errors: {
        facilities: facilityErrors,
        healthcareWorkers: workerErrors,
        users: userErrors,
      },
    };
  } catch (error) {
    errorLog("Critical error in dummy data generation", error);
    throw error;
  }
};
