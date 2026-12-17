// Deployment configuration for the static site.
// The API base URL (including the /api prefix) is read at page load, so pointing the UI at a new Worker
// is a one-line change here and needs no rebuild.
window.__HL_CONFIG__ = {
  apiUrl: "https://hamzza-law.info-hamzzalaw.workers.dev/api",
};
