/**
 * Collection References Update Script
 *
 * This script helps find and suggest updates for Firestore collection references
 * across the features directory of the application.
 */

// This script would be implemented as a Node.js tool to:
// 1. Search for string literals passed to collection() and doc() functions
// 2. Suggest replacements using the COLLECTIONS constant
// 3. Generate reports or even automatically update files with permission

// Example implementation for a simple search:
const fs = require("fs");
const path = require("path");
const { COLLECTION_NAME_MAPPING } = require("./update-collection-names");

// Configuration
const FEATURES_DIR = path.resolve(__dirname, "../../src/features");
const COLLECTIONS_IMPORT = `import { COLLECTIONS } from "@/lib/constants/collections";`;
const FILE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx"];

// Patterns to find collection references
const COLLECTION_PATTERNS = [
  /collection\(\s*db\s*,\s*['"]([\w_]+)['"]\s*\)/g, // collection(db, "name")
  /doc\(\s*db\s*,\s*['"]([\w_]+)['"]\s*,/g, // doc(db, "name", id)
  /const\s+\w+\s*=\s*collection\(\s*db\s*,\s*['"]([\w_]+)['"]\s*\)/g, // const var = collection(db, "name")
];

// Find all relevant files in the features directory
function findFiles(dir, extensions, fileList = []) {
  const files = fs.readdirSync(dir);

  files.forEach((file) => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);

    if (stat.isDirectory()) {
      findFiles(filePath, extensions, fileList);
    } else if (extensions.includes(path.extname(filePath).toLowerCase())) {
      fileList.push(filePath);
    }
  });

  return fileList;
}

// Analyze a file for collection references
function analyzeFile(filePath) {
  try {
    const content = fs.readFileSync(filePath, "utf8");
    let matches = [];
    let hasCollectionsImport = content.includes(COLLECTIONS_IMPORT);

    // Check for collection and doc usage
    COLLECTION_PATTERNS.forEach((pattern) => {
      const patternMatches = [...content.matchAll(pattern)];
      matches = [...matches, ...patternMatches];
    });

    // Filter for unique collection names
    const collectionNames = [...new Set(matches.map((match) => match[1]))];

    // Map to standardized names
    const updates = collectionNames
      .map((name) => {
        const standardName = COLLECTION_NAME_MAPPING[name];
        if (!standardName || standardName === name) return null;

        return {
          original: name,
          standardized: standardName,
          constant: Object.entries(COLLECTION_NAME_MAPPING)
            .find(([_, value]) => value === standardName)?.[0]
            .toUpperCase(),
        };
      })
      .filter(Boolean);

    return {
      filePath,
      hasCollectionsImport,
      updates,
      needsUpdate:
        updates.length > 0 || (updates.length > 0 && !hasCollectionsImport),
    };
  } catch (error) {
    console.error(`Error analyzing ${filePath}:`, error);
    return { filePath, error: error.message };
  }
}

// Generate update suggestions
function generateSuggestions() {
  console.log("Searching for collection references...");
  const files = findFiles(FEATURES_DIR, FILE_EXTENSIONS);
  console.log(`Found ${files.length} files to analyze`);

  const results = [];

  files.forEach((file) => {
    const analysis = analyzeFile(file);
    if (analysis.needsUpdate) {
      results.push(analysis);
    }
  });

  console.log(`Found ${results.length} files that need updates`);

  results.forEach((result) => {
    console.log(`\nFile: ${path.relative(FEATURES_DIR, result.filePath)}`);
    if (!result.hasCollectionsImport) {
      console.log(`  - Add import: ${COLLECTIONS_IMPORT}`);
    }

    result.updates.forEach((update) => {
      console.log(
        `  - Replace "${update.original}" with COLLECTIONS.${update.constant}`
      );
    });
  });
}

// Execute if run directly
if (require.main === module) {
  generateSuggestions();
}

module.exports = {
  findFiles,
  analyzeFile,
  generateSuggestions,
};
