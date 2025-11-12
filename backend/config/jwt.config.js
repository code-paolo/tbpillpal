const dotenv = require("dotenv");
const path = require("path"); // Import the path module

// Construct the path to the .env file in the parent directory (backend root)
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const secretString = process.env.JWT_SECRET_STRING;

if (!secretString) {
  console.error(
    "FATAL ERROR: JWT_SECRET_STRING is not defined in your .env file in the backend directory."
  );
  console.error(
    "Please create a .env file in /backend with JWT_SECRET_STRING='yoursecuresecret'"
  );
  process.exit(1); // Stop the application if the secret is not set
}

module.exports = {
  JWT_SECRET: new TextEncoder().encode(secretString),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "2h",
  REFRESH_TOKEN_EXPIRES_IN: process.env.REFRESH_TOKEN_EXPIRES_IN || "24hr",
};
