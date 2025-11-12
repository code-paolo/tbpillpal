/**
 * Treatment Completion Service
 *
 * Handles the logic for completing TB treatment when all criteria are met.
 * Includes certificate generation and outcome tracking functionality.
 */
import { DocumentReference, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  doc,
  updateDoc,
  serverTimestamp,
  Timestamp,
  addDoc,
  collection,
  getDoc,
  getDocs,
} from "firebase/firestore";
import { patientTimelineService } from "../../patient-timeline/patient-timeline-service";
import { treatmentPlanService } from "../treatment-plan-service";
import { getStorage, ref, uploadString } from "firebase/storage";
import { createMonthlyCheckupProgressEntry } from "../../patient-progress/services/patient-progress-service";
import { sendSms } from "@/services/sms-service";
import { patientNotificationService } from "@/services/patient-notification-service";
import { treatmentCompletionMessage } from "@/services/sms-fixed-messages/messages";
