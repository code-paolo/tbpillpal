/**
 * Application configuration based on environment
 */

// Detect environment
const isProd = import.meta.env.MODE === "production";

// Get the current hostname for production use
const currentHostname =
  typeof window !== "undefined" ? window.location.origin : "";

const BACKEND_URL = "https://pilly-v2-server-yk4z.onrender.com";

// Base URL for the application - use current origin in production
export const BASE_URL = isProd ? currentHostname : "/"; // Use current hostname in production

// API URL for backend requests
export const API_URL = `${BACKEND_URL}/api`;

// Function to get full URL with base
export const getFullUrl = (path: string): string => {
  // Remove leading slash if present to avoid double slashes
  const cleanPath = path.startsWith("/") ? path.substring(1) : path;
  return `${currentHostname}/${cleanPath}`; // Always use current hostname for full URLs
};

// Export configuration object
const config = {
  BASE_URL,
  API_URL,
  BACKEND_URL,
  getFullUrl,
  isProd,
};

export default config;
