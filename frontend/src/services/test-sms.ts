// Test SMS Service
import { sendSms } from "./sms-service";

// TextBee API credentials - set directly for testing
// In production, these should come from environment variables

// Override the import.meta.env with our test values
// @ts-ignore
if (!import.meta.env) import.meta.env = {};
// @ts-ignore

// @ts-ignore

// Run test
async function runTest() {
  try {
    console.log("Testing SMS service with:");
    console.log(
      "API Key:",
      import.meta.env.VITE_TEXTBEE_APIKEY.substring(0, 8) + "..."
    );
    console.log(
      "Device ID:",
      import.meta.env.VITE_TEXTBEE_DEV_ID.substring(0, 8) + "..."
    );

    const testPhoneNumber = "+639761231481"; // Replace with an actual test number
    console.log("Sending to:", testPhoneNumber);

    const result = await sendSms({
      recipients: [testPhoneNumber],
      message: "This is a test message from TB PillPal. Please ignore.",
    });

    console.log("SMS test result:", result);
  } catch (error) {
    console.error("SMS test failed:", error);
  }
}

// Run the test
runTest();

/* 
To run this test:
1. Open a terminal in the frontend directory
2. Run: npx ts-node --transpile-only src/services/test-sms.ts
*/
