const fs = require("fs");
const express = require("express");
const cors = require("cors");
const path = require("path");
const dotenv = require("dotenv");

// Load environment variables from an external .env file first (outside the repo
// on SiteGround), falling back to standard local .env locations. Existing
// process.env entries always take precedence over values in the file.
const nodeAppDir = path.resolve(__dirname, "../../../..");
const nodeAppEnvLocal =
  path.basename(nodeAppDir) === ".nodeapp"
    ? path.join(nodeAppDir, ".env-local")
    : null;

const envCandidates = [
  process.env.ENV_FILE ? { label: "ENV_FILE", path: process.env.ENV_FILE } : null,
  nodeAppEnvLocal ? { label: ".nodeapp/.env-local", path: nodeAppEnvLocal } : null,
  process.env.DATA_DIR
    ? { label: "DATA_DIR/.env", path: path.join(process.env.DATA_DIR, ".env") }
    : null,
  { label: "repo-root/.env", path: path.resolve(__dirname, "../../.env") },
  { label: "cwd/.env", path: path.resolve(process.cwd(), ".env") },
].filter(Boolean);

let loadedEnvSource = null;
for (const candidate of envCandidates) {
  if (fs.existsSync(candidate.path)) {
    const result = dotenv.config({ path: candidate.path, quiet: true });
    if (!result.error) {
      loadedEnvSource = candidate.label;
    } else {
      console.error(`Failed to load .env from ${candidate.label}`);
    }
    break;
  }
}

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API Routes (must be defined before serving static files)
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "Backend server is running" });
});

app.get("/api", (req, res) => {
  res.json({ message: "Welcome to the backend API! Endpoint hit!" });
});

// Allowlisted non-secret env vars for verifying SiteGround runtime configuration.
const ALLOWED_ENV_VARS = [
  "SITE_URL",
  "DATA_DIR",
  "NODE_DISABLE_COMPILE_CACHE",
  "TARGET",
];

app.get("/api/runtime-config", (req, res) => {
  const env = Object.fromEntries(
    ALLOWED_ENV_VARS.map((key) => [key, process.env[key] ?? null])
  );
  res.json({
    runningOnSiteGround: Boolean(process.env.SITE_URL || process.env.DATA_DIR),
    envFileSource: loadedEnvSource,
    target: env.TARGET,
    targetHit: env.TARGET === "HIT",
    env,
  });
});

// Serve static files from frontend
const frontendDistPath = path.join(__dirname, "../../frontend/dist");
app.use(express.static(frontendDistPath));

// For SPA: all routes that are not /api should serve index.html
app.get("*", (req, res) => {
  // If the route starts with /api, it shouldn't reach here, but for safety:
  if (req.path.startsWith("/api")) {
    return res.status(404).json({ error: "API route not found" });
  }
  // Serve index.html for all other routes (SPA routing)
  res.sendFile(path.join(frontendDistPath, "index.html"));
});

// Start server
app.listen(PORT, () => {
  console.log(`Backend server is running on http://localhost:${PORT}`);
  console.log(`Serving static files from: ${frontendDistPath}`);
});
