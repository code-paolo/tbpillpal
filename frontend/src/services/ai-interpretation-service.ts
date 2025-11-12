// Import only from our browser-compatible service
import { createGroqChatCompletion } from "./groq-api-service";

/**
 * Service to provide AI-powered interpretations of lab results
 * Uses browser-compatible Groq API implementation
 */
export const aiInterpretationService = {
  /**
   * Get an AI interpretation of a lab result
   * @param testType The type of test (e.g. "Sputum", "GeneXpert")
   * @param result The test result text
   * @returns Promise with the interpretation text
   */
  async interpretLabResult(testType: string, result: string): Promise<string> {
    try {
      // Create a prompt that asks for a professional interpretation
      const prompt = `
        As a medical professional, please interpret the following laboratory test result:
        
        Test Type: ${testType}
        Result: ${result}
        
        Please provide:
        1. A clear explanation of what this result means in plain language
        2. The clinical significance of this result in TB treatment
        3. Any important follow-up recommendations based on this result
        
        Keep the interpretation concise (3-4 sentences), professional, and focused on TB treatment.
      `;

      // Call the Groq API via our browser-compatible implementation
      const completion = await createGroqChatCompletion({
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
        model: "llama-3.3-70b-versatile",
        temperature: 0.3, // Lower temperature for more consistent, medical responses
        max_tokens: 250, // Limit response size
      });

      // Extract and return the interpretation
      const interpretation =
        completion.choices[0]?.message?.content ||
        "Unable to generate interpretation. Please consult with a healthcare professional.";

      return interpretation;
    } catch (error) {
      console.error("Error getting AI interpretation:", error);
      throw new Error(
        "The AI interpretation service is currently unavailable. Please try again later or consult with a healthcare professional."
      );
    }
  },

  /**
   * Get an AI-generated explanation for a specific type of test
   * @param testType The type of test to explain
   * @returns Promise with the explanation text
   */
  async explainLabTest(testType: string): Promise<string> {
    try {
      const prompt = `
        Briefly explain what a ${testType} test is in the context of TB diagnosis and treatment.
        Keep the explanation concise (2-3 sentences) and easy to understand.
      `;

      const completion = await createGroqChatCompletion({
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
        model: "llama-3.3-70b-versatile",
        temperature: 0.3,
        max_tokens: 150,
      });

      return (
        completion.choices[0]?.message?.content ||
        "Test explanation unavailable."
      );
    } catch (error) {
      console.error("Error getting test explanation:", error);
      throw new Error(
        "The AI explanation service is currently unavailable. Please try again later."
      );
    }
  },
};
