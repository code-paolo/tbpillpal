/**
 * Browser-compatible implementation of Groq API client
 *
 * This is a simpler alternative to the official Groq SDK
 * which has Node.js dependencies that can cause issues in browser environments
 */

// Removed: import imageCompression from "browser-image-compression";

// API key would normally be stored in environment variables

// Define types for multimodal content parts
interface GroqMessageContentText {
  type: "text";
  text: string;
}
interface GroqMessageContentImage {
  type: "image_url";
  image_url: { url: string; detail?: "low" | "high" | "auto" };
}
type GroqMessageContentPart = GroqMessageContentText | GroqMessageContentImage;

interface GroqMessage {
  role: "user" | "system" | "assistant";
  content: string | GroqMessageContentPart[]; // Modified for multimodal
}

interface GroqCompletionRequest {
  model: string;
  messages: GroqMessage[];
  temperature?: number;
  max_tokens?: number;
}

interface GroqCompletionChoice {
  message: {
    role: string;
    // Message content can be string (text models) or potentially structured for multimodal,
    // but typically for vision models, the response content is still a string.
    content: string;
  };
  index: number;
  finish_reason: string;
}

interface GroqCompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: GroqCompletionChoice[];
}

// Default fallback responses for different types of prompts
const FALLBACK_RESPONSES: Record<string, string> = {
  Sputum:
    "Sputum tests examine respiratory secretions for acid-fast bacilli (AFB), which are indicative of TB infection. Positive results suggest active TB, while negative results may indicate absence of TB or need for more sensitive testing.",
  GeneXpert:
    "GeneXpert is a molecular test that detects TB DNA and rifampicin resistance. It's more sensitive than sputum microscopy and provides results in hours instead of days, enabling rapid treatment decisions.",
  LFT: "Liver Function Tests (LFTs) monitor for hepatotoxicity during TB treatment. Regular monitoring is important as first-line TB medications can cause liver damage in some patients.",
  CBC: "Complete Blood Count (CBC) tests assess overall health and monitor for medication side effects during TB treatment. It can reveal anemia, infection severity, or other hematologic abnormalities.",
  HIV: "HIV testing is recommended for all TB patients as TB-HIV co-infection requires coordinated treatment approaches. HIV infection significantly impacts TB progression and treatment outcomes.",
  default:
    "This laboratory test helps healthcare providers diagnose or monitor tuberculosis infection. Results should be interpreted by qualified medical professionals in the context of clinical findings.",
  // Removed: image_validation_fail
};

/**
 * Creates a chat completion using the Groq API
 */
export const createGroqChatCompletion = async (
  request: GroqCompletionRequest
): Promise<GroqCompletionResponse> => {
  const requestBody = JSON.stringify(request);
  let loggableRequest = { ...request };
  // Simplified logging if not expecting image data anymore for general use
  if (
    request.messages[0]?.content &&
    typeof request.messages[0].content !== "string"
  ) {
    // If content is complex (e.g. array for multimodal), log a placeholder or just part of it
    loggableRequest.messages = request.messages.map((msg) => ({
      ...msg,
      content:
        typeof msg.content === "string" ? msg.content : "[Complex Content]",
    })) as any;
  }
  console.log(
    "Sending request to Groq API. URL:",
    GROQ_API_URL,
    "Request:",
    JSON.stringify(loggableRequest, null, 2)
  );

  try {
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GROQ_API_KEY}`,
      },
      body: requestBody,
    });

    if (!response.ok) {
      console.error(
        `Groq API HTTP Error: ${response.status} ${response.statusText}`
      );
      let errorDataMessage = "No additional error data from response body.";
      try {
        const errorData = await response.json();
        errorDataMessage = JSON.stringify(errorData);
      } catch (e) {
        try {
          const errorText = await response.text();
          errorDataMessage = errorText;
        } catch (textError) {
          errorDataMessage = "Failed to get error data as JSON or text.";
        }
      }
      console.error("Groq API error response data:", errorDataMessage);
      throw new Error(
        `Groq API error: ${response.status} ${response.statusText}. Response data: ${errorDataMessage}`
      );
    }
    return await response.json();
  } catch (error) {
    console.error("Error during createGroqChatCompletion call:", error);
    let fallbackMessage = FALLBACK_RESPONSES.default;
    // Fallback logic simplified, as image specific fallback is removed.
    if (
      request.messages.length > 0 &&
      typeof request.messages[0].content === "string"
    ) {
      const promptContent = request.messages[0].content as string;
      Object.keys(FALLBACK_RESPONSES).forEach((testType) => {
        if (promptContent.includes(`Test Type: ${testType}`)) {
          fallbackMessage = FALLBACK_RESPONSES[testType];
        }
      });
    }
    // Removed: else if for image_url check for fallback

    return {
      id: "fallback-response-api-error",
      object: "chat.completion",
      created: Date.now(),
      model: request.model,
      choices: [
        {
          message: {
            role: "assistant",
            content: fallbackMessage,
          },
          index: 0,
          finish_reason: "api_error_fallback",
        },
      ],
    };
  }
};
