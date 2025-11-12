import { faker } from "@faker-js/faker";
import {
  addDoc,
  collection,
  doc,
  setDoc,
  DocumentReference,
  Timestamp,
} from "firebase/firestore";
import { db } from "../config/firebase";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "../config/firebase";

// Helper function to generate a random item from an array
const randomItem = <T>(arr: T[]): T =>
  arr[Math.floor(Math.random() * arr.length)];

// Helper function to generate a random date within a range
const randomDate = (start: Date, end: Date): Date => {
  return new Date(
    start.getTime() + Math.random() * (end.getTime() - start.getTime())
  );
};

// Helper function to generate a TB code
const generateTbCode = (): string => {
  return `TB${faker.number.int({ min: 10000, max: 99999 })}`;
};

// Generate dummy data for users and patients
const generateUsersAndPatients = async (count: number) => {
  const users = [];
  const patients = [];

  for (let i = 0; i < count; i++) {
    try {
      // Generate user data
      const firstName = faker.person.firstName();
      const lastName = faker.person.lastName();
      const email = faker.internet.email({ firstName, lastName });
      const password = faker.internet.password({ length: 10 });

      // Create Firebase auth user
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
      const uid = userCredential.user.uid;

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
        created_at: Timestamp,
        updated_at: Timestamp,
      };

      // Add to Firestore
      const userRef = doc(db, "users", uid);
      await setDoc(userRef, userData);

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
        created_at: Timestamp,
        updated_at: Timestamp,
      };

      // Add to Firestore
      const patientRef = await addDoc(collection(db, "patients"), patientData);

      // Store references
      users.push({ id: uid, ...userData });
      patients.push({ id: patientRef.id, ...patientData });

      console.log(
        `Created user and patient: ${firstName} ${lastName} (${tbCode})`
      );
    } catch (error) {
      console.error("Error creating user and patient:", error);
    }
  }

  return { users, patients };
};

// Generate dummy data for healthcare workers
const generateHealthcareWorkers = async (count: number) => {
  const healthcareWorkers = [];

  for (let i = 0; i < count; i++) {
    try {
      // Generate user data
      const firstName = faker.person.firstName();
      const lastName = faker.person.lastName();
      const email = faker.internet.email({ firstName, lastName });
      const password = faker.internet.password({ length: 10 });

      // Create Firebase auth user
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
      const uid = userCredential.user.uid;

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
        created_at: Timestamp,
        updated_at: Timestamp,
      };

      // Add to Firestore
      const userRef = doc(db, "users", uid);
      await setDoc(userRef, userData);

      // Create healthcare worker document
      const healthcareWorkerData = {
        user_ref: userRef,
        facility_ref: doc(db, "facilities", faker.string.uuid()),
        created_at: Timestamp,
        updated_at: Timestamp,
      };

      // Add to Firestore
      const workerRef = await addDoc(
        collection(db, "healthcare_workers"),
        healthcareWorkerData
      );

      // Store reference
      healthcareWorkers.push({ id: workerRef.id, ...healthcareWorkerData });

      console.log(`Created healthcare worker: ${firstName} ${lastName}`);
    } catch (error) {
      console.error("Error creating healthcare worker:", error);
    }
  }

  return healthcareWorkers;
};

// Generate dummy data for facilities
const generateFacilities = async (count: number) => {
  const facilities = [];

  for (let i = 0; i < count; i++) {
    const facility = {
      name: faker.company.name(),
      address: faker.location.streetAddress(),
      city: faker.location.city(),
      province: faker.location.state(),
      contact_number: faker.phone.number(),
    };

    // Add to Firestore
    const facilityRef = await addDoc(collection(db, "facilities"), facility);
    facilities.push({ id: facilityRef.id, ...facility });
  }

  return facilities;
};

// Generate dummy data for treatment plans
const generateTreatmentPlans = async (
  patients: any[],
  healthcareWorkers: any[],
  count: number
) => {
  const treatmentPlans = [];

  for (let i = 0; i < count; i++) {
    const patient = randomItem(patients);
    const healthcareWorker = randomItem(healthcareWorkers);
    const startDate = faker.date.past();
    const endDate = new Date(startDate);
    endDate.setMonth(
      endDate.getMonth() + faker.number.int({ min: 6, max: 24 })
    );

    const treatmentPlan = {
      patient_ref: doc(db, "patients", patient.id),
      tb_code: patient.tb_code,
      regimen_ref: doc(db, "regimens", faker.string.uuid()),
      start_date: startDate,
      end_date: endDate,
      status: faker.helpers.arrayElement([
        "Ongoing",
        "Completed",
        "Abandoned",
        "Failed",
      ]),
      prescribed_by: doc(db, "healthcare_workers", healthcareWorker.id),
      notes: faker.lorem.paragraph(),
      relapse_reference_ref: faker.helpers.maybe(
        () => doc(db, "treatment_plans", faker.string.uuid()),
        { probability: 0.2 }
      ),
    };

    // Add to Firestore
    const planRef = await addDoc(
      collection(db, "treatment_plans"),
      treatmentPlan
    );
    treatmentPlans.push({ id: planRef.id, ...treatmentPlan });
  }

  return treatmentPlans;
};

// Generate dummy data for medication intakes
const generateMedicationIntakes = async (
  patients: any[],
  healthcareWorkers: any[],
  count: number
) => {
  const medicationIntakes = [];

  for (let i = 0; i < count; i++) {
    const patient = randomItem(patients);
    const healthcareWorker = randomItem(healthcareWorkers);
    const intakeTime = faker.date.recent();

    const medicationIntake = {
      patient_ref: doc(db, "patients", patient.id),
      tb_code: patient.tb_code,
      treatment_phase_ref: doc(db, "treatment_phases", faker.string.uuid()),
      medication_name: faker.helpers.arrayElement([
        "Isoniazid",
        "Rifampin",
        "Pyrazinamide",
        "Ethambutol",
      ]),
      dosage: faker.helpers.arrayElement(["300mg", "600mg", "1500mg", "800mg"]),
      intake_time: intakeTime,
      adherence_status: faker.helpers.arrayElement([
        "Pending",
        "Missed",
        "Taken",
      ]),
      video_url: faker.helpers.maybe(() => faker.internet.url(), {
        probability: 0.3,
      }),
      recorded_by: doc(db, "healthcare_workers", healthcareWorker.id),
      created_at: intakeTime,
      updated_at: intakeTime,
    };

    // Add to Firestore
    const intakeRef = await addDoc(
      collection(db, "medication_intakes"),
      medicationIntake
    );
    medicationIntakes.push({ id: intakeRef.id, ...medicationIntake });
  }

  return medicationIntakes;
};

// Generate dummy data for monthly checkups
const generateMonthlyCheckups = async (
  patients: any[],
  healthcareWorkers: any[],
  count: number
) => {
  const monthlyCheckups = [];

  for (let i = 0; i < count; i++) {
    const patient = randomItem(patients);
    const healthcareWorker = randomItem(healthcareWorkers);
    const checkupDate = faker.date.recent();

    const monthlyCheckup = {
      patient_ref: doc(db, "patients", patient.id),
      tb_code: patient.tb_code,
      healthcare_worker_ref: doc(db, "healthcare_workers", healthcareWorker.id),
      checkup_date: checkupDate,
      weight: faker.number.float({ min: 40, max: 100, fractionDigits: 1 }),
      symptom_review: faker.lorem.paragraph(),
      physical_exam_notes: faker.lorem.paragraph(),
      adherence_check: faker.lorem.paragraph(),
      side_effects: faker.helpers.maybe(() => faker.lorem.paragraph(), {
        probability: 0.3,
      }),
      labs_requested: faker.helpers.maybe(() => faker.lorem.paragraph(), {
        probability: 0.4,
      }),
      lab_results_summary: faker.helpers.maybe(() => faker.lorem.paragraph(), {
        probability: 0.3,
      }),
      nutrition_status: faker.helpers.arrayElement(["Good", "Fair", "Poor"]),
      mental_health_notes: faker.helpers.maybe(() => faker.lorem.paragraph(), {
        probability: 0.5,
      }),
      counseling_notes: faker.helpers.maybe(() => faker.lorem.paragraph(), {
        probability: 0.4,
      }),
      followup_plan: faker.lorem.paragraph(),
      next_checkup_date: new Date(
        checkupDate.getTime() + 30 * 24 * 60 * 60 * 1000
      ),
      notes: faker.lorem.paragraph(),
      created_at: checkupDate,
    };

    // Add to Firestore
    const checkupRef = await addDoc(
      collection(db, "monthly_checkups"),
      monthlyCheckup
    );
    monthlyCheckups.push({ id: checkupRef.id, ...monthlyCheckup });
  }

  return monthlyCheckups;
};

// Generate dummy data for lab results
const generateLabResults = async (patients: any[], count: number) => {
  const labResults = [];

  for (let i = 0; i < count; i++) {
    const patient = randomItem(patients);
    const testDate = faker.date.recent();

    const labResult = {
      patient_ref: doc(db, "patients", patient.id),
      tb_code: patient.tb_code,
      test_type: faker.helpers.arrayElement([
        "Sputum",
        "GeneXpert",
        "LFT",
        "CBC",
        "HIV",
      ]),
      result: faker.helpers.arrayElement([
        "Positive",
        "Negative",
        "Inconclusive",
      ]),
      test_date: testDate,
      tested_by: faker.person.fullName(),
      file_upload: faker.helpers.maybe(() => faker.internet.url(), {
        probability: 0.7,
      }),
    };

    // Add to Firestore
    const resultRef = await addDoc(collection(db, "lab_results"), labResult);
    labResults.push({ id: resultRef.id, ...labResult });
  }

  return labResults;
};

// Generate dummy data for notifications
const generateNotifications = async (
  patients: any[],
  users: any[],
  medicationIntakes: any[],
  count: number
) => {
  const notifications = [];

  for (let i = 0; i < count; i++) {
    const patient = randomItem(patients);
    const user = randomItem(users);
    const medicationIntake = randomItem(medicationIntakes);
    const createdAt = faker.date.recent();

    const notification = {
      patient_ref: doc(db, "patients", patient.id),
      tb_code: patient.tb_code,
      triggered_by: faker.helpers.arrayElement([
        "system",
        "healthcare_worker",
        "admin",
      ]),
      notification_type: faker.helpers.arrayElement([
        "MissedDose",
        "CriticalAlert",
        "MonthlyCheckup",
        "LabResult",
      ]),
      related_intake_ref: faker.helpers.maybe(
        () => doc(db, "medication_intakes", medicationIntake.id),
        { probability: 0.4 }
      ),
      notified_user_ref: doc(db, "users", user.id),
      message: faker.lorem.sentence(),
      status: faker.helpers.arrayElement(["Unread", "Read", "Resolved"]),
      created_at: createdAt,
      read_at: faker.helpers.maybe(
        () => new Date(createdAt.getTime() + Math.random() * 86400000),
        { probability: 0.7 }
      ),
      resolved_at: faker.helpers.maybe(
        () => new Date(createdAt.getTime() + Math.random() * 172800000),
        { probability: 0.5 }
      ),
    };

    // Add to Firestore
    const notificationRef = await addDoc(
      collection(db, "notifications"),
      notification
    );
    notifications.push({ id: notificationRef.id, ...notification });
  }

  return notifications;
};

// Main function to generate all dummy data
export const generateDummyData = async () => {
  console.log("Generating dummy data...");

  try {
    // Generate users and patients first
    const { users, patients } = await generateUsersAndPatients(15);
    console.log(
      `Generated ${users.length} users and ${patients.length} patients`
    );

    // Generate facilities
    const facilities = await generateFacilities(5);
    console.log(`Generated ${facilities.length} facilities`);

    // Generate healthcare workers
    const healthcareWorkers = await generateHealthcareWorkers(10);
    console.log(`Generated ${healthcareWorkers.length} healthcare workers`);

    // Generate treatment plans
    const treatmentPlans = await generateTreatmentPlans(
      patients,
      healthcareWorkers,
      10
    );
    console.log(`Generated ${treatmentPlans.length} treatment plans`);

    // Generate medication intakes
    const medicationIntakes = await generateMedicationIntakes(
      patients,
      healthcareWorkers,
      50
    );
    console.log(`Generated ${medicationIntakes.length} medication intakes`);

    // Generate monthly checkups
    const monthlyCheckups = await generateMonthlyCheckups(
      patients,
      healthcareWorkers,
      30
    );
    console.log(`Generated ${monthlyCheckups.length} monthly checkups`);

    // Generate lab results
    const labResults = await generateLabResults(patients, 20);
    console.log(`Generated ${labResults.length} lab results`);

    // Generate notifications
    const notifications = await generateNotifications(
      patients,
      users,
      medicationIntakes,
      40
    );
    console.log(`Generated ${notifications.length} notifications`);

    console.log("Dummy data generation completed successfully!");
    return {
      users,
      patients,
      facilities,
      healthcareWorkers,
      treatmentPlans,
      medicationIntakes,
      monthlyCheckups,
      labResults,
      notifications,
    };
  } catch (error) {
    console.error("Error generating dummy data:", error);
    throw error;
  }
};

// Export a function to run the script
export const runDummyDataGenerator = async () => {
  try {
    await generateDummyData();
    console.log("Dummy data generation completed successfully!");
  } catch (error) {
    console.error("Failed to generate dummy data:", error);
  }
};
