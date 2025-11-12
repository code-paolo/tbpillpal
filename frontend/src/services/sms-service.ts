import axios, { AxiosError } from "axios";
import {
  monthlyCheckupRescheduledMessage,
  privacyPolicyAndTermsMessage,
} from "./sms-fixed-messages/messages";

// Add TypeScript interface for the extended window object
interface ExtendedWindow extends Window {
  _textbeeTest?: {
    apiKey?: string;
    deviceId?: string;
  };
}

// Use the extended window type

// Environment variables for TextBee credentials
const TEXTBEE_API_KEY = import.meta.env.VITE_TEXTBEE_APIKEY;
const TEXTBEE_DEVICE_ID = import.meta.env.VITE_TEXTBEE_DEV_ID;
const TEXTBEE_BASE_URL = "https://api.textbee.dev/api/v1";

// Temporary debug log - REMOVE IN PRODUCTION
console.log(
  "TextBee API Key (loaded):",
  TEXTBEE_API_KEY ? `${TEXTBEE_API_KEY.substring(0, 8)}...` : "NOT LOADED"
);
console.log(
  "TextBee Device ID (loaded):",
  TEXTBEE_DEVICE_ID ? `${TEXTBEE_DEVICE_ID.substring(0, 8)}...` : "NOT LOADED"
);
console.log("TextBee Base URL:", TEXTBEE_BASE_URL);

interface SendSmsParams {
  recipients: string[]; // Array of phone numbers in E.164 format (e.g., ['+1234567890'])
  message: string; // The text message content
}

interface TextBeeErrorResponse {
  error?: string;
  message?: string | string[]; // The API sometimes returns message as string array
  [key: string]: any;
}
interface TextBeeSuccessResponse {
  status?: string;
  message_id?: string;
  message?: string;
  data?: any;
  [key: string]: any;
}

type TextBeeResponse = TextBeeSuccessResponse | TextBeeErrorResponse;

/**
 * Sends an SMS message using the TextBee API.
 *
 * @param recipients An array of phone numbers in E.164 format (e.g., ['+1234567890']).
 * @param message The text message content.
 * @returns A promise that resolves with the API response.
 * @throws Will throw an error if the API key or device ID is not configured, or if the API request fails.
 */
export const sendSms = async ({
  recipients,
  message,
}: SendSmsParams): Promise<TextBeeResponse> => {
  // Check explicitly for missing credentials
  if (!TEXTBEE_API_KEY) {
    const errorMsg =
      "TextBee API Key is not configured. Check your environment variables.";
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  if (!TEXTBEE_DEVICE_ID) {
    const errorMsg =
      "TextBee Device ID is not configured. Check your environment variables.";
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  if (!recipients || recipients.length === 0) {
    const errorMsg = "Recipients array cannot be null or empty.";
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  if (!message || message.trim() === "") {
    const errorMsg = "Message content cannot be null or empty.";
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  const url = `${TEXTBEE_BASE_URL}/gateway/devices/${TEXTBEE_DEVICE_ID}/send-sms`;
  const payload = {
    recipients,
    message,
  };
  const headers = {
    "x-api-key": TEXTBEE_API_KEY,
  };

  try {
    // Add more detailed logging
    console.log("SMS Request details:", {
      url,
      deviceId: TEXTBEE_DEVICE_ID.substring(0, 8) + "...",
      apiKeyPresent: !!TEXTBEE_API_KEY,
      recipientCount: recipients.length,
      messageLength: message.length,
    });

    console.log(
      `Attempting to send SMS via TextBee to: ${recipients.join(", ")}`
    );
    const response = await axios.post<TextBeeResponse>(url, payload, {
      headers,
    });
    console.log("SMS sent successfully via TextBee:", response.data);
    return response.data;
  } catch (error) {
    let errorMessage = "Failed to send SMS via TextBee.";
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<TextBeeErrorResponse>;

      // Add detailed response logging
      console.error("TextBee API Error Response:");
      console.error("Status:", axiosError.response?.status);
      console.error(
        "Response Data:",
        JSON.stringify(axiosError.response?.data, null, 2)
      );
      console.error("Request URL:", axiosError.config?.url);
      console.error("Request Method:", axiosError.config?.method);
      console.error(
        "Request Headers:",
        JSON.stringify(axiosError.config?.headers, null, 2)
      );

      const apiError =
        axiosError.response?.data?.error || axiosError.response?.data?.message;
      if (apiError) {
        errorMessage = `TextBee API Error: ${axiosError.response?.status} - ${
          Array.isArray(apiError) ? apiError.join(", ") : apiError
        }`;
      } else if (axiosError.response?.status) {
        errorMessage = `TextBee API Error: ${axiosError.response.status} - ${axiosError.message}`;
      } else {
        errorMessage = `TextBee API Error: ${axiosError.message}`;
      }
    } else if (error instanceof Error) {
      console.error("Error sending SMS:", error.message);
      console.error("Error stack:", error.stack);
      errorMessage = error.message;
    } else {
      console.error("An unknown error occurred while sending SMS:", error);
    }
    throw new Error(errorMessage);
  }
};

// Interface for monthly checkup rescheduling SMS parameters
export interface MonthlyCheckupReschedulingSmsParams {
  patientName: string;
  patientPhoneNumber: string; // Single phone number in E.164 format
  checkupMonth: number | string;
  originalDate: Date;
  newDate: Date;
  reason?: string;
}

/**
 * Sends a monthly checkup rescheduling SMS notification to a patient.
 *
 * @param params The rescheduling notification parameters
 * @returns A promise that resolves with the SMS API response
 * @throws Will throw an error if SMS sending fails
 */
export const sendMonthlyCheckupReschedulingSms = async ({
  patientName,
  patientPhoneNumber,
  checkupMonth,
  originalDate,
  newDate,
  reason = "holiday schedule",
}: MonthlyCheckupReschedulingSmsParams): Promise<TextBeeResponse> => {
  try {
    // Generate the rescheduling message
    const message = monthlyCheckupRescheduledMessage(
      patientName,
      checkupMonth,
      originalDate,
      newDate,
      reason
    );

    // Send the SMS
    const response = await sendSms({
      recipients: [patientPhoneNumber],
      message,
    });

    console.log(
      `Monthly checkup rescheduling SMS sent successfully to ${patientName} (${patientPhoneNumber})`
    );
    return response;
  } catch (error) {
    console.error(
      `Failed to send monthly checkup rescheduling SMS to ${patientName} (${patientPhoneNumber}):`,
      error
    );
    throw error;
  }
};

// Interface for privacy policy and terms SMS parameters
export interface PrivacyPolicyAndTermsSmsParams {
  patientName: string;
  patientPhoneNumber: string; // Single phone number in E.164 format
}

/**
 * Sends privacy policy and terms & conditions links to a patient via SMS.
 *
 * @param params The privacy policy and terms notification parameters
 * @returns A promise that resolves with the SMS API response
 * @throws Will throw an error if SMS sending fails
 */
export const sendPrivacyPolicyAndTermsSms = async ({
  patientName,
  patientPhoneNumber,
}: PrivacyPolicyAndTermsSmsParams): Promise<TextBeeResponse> => {
  try {
    // Generate the privacy policy and terms message
    const message = privacyPolicyAndTermsMessage(patientName);

    // Send the SMS
    const response = await sendSms({
      recipients: [patientPhoneNumber],
      message,
    });

    console.log(
      `Privacy policy and terms SMS sent successfully to ${patientName} (${patientPhoneNumber})`
    );
    return response;
  } catch (error) {
    console.error(
      `Failed to send privacy policy and terms SMS to ${patientName} (${patientPhoneNumber}):`,
      error
    );
    throw error;
  }
};
