import { config } from "dotenv";
import { resolve } from "path";
import { generateDummyData } from "./generate-dummy-data";

// Load environment variables from .env file
config({ path: resolve(__dirname, "../../.env") });

// Run the dummy data generator
generateDummyData()
  .then(() => {
    console.log("Dummy data generation completed successfully!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("Error generating dummy data:", error);
    process.exit(1);
  });
