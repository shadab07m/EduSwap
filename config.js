// Backend API URL configuration for GitHub Pages (production) and local development
(function () {
  const isLocalHost =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.protocol === "file:";

  // Replace the production URL below with your Railway app URL after deploying backend/
  const RAILWAY_BACKEND_URL = "https://eduswap-production-7208bac7.up.railway.app";

  window.EDUSWAP_API_URL = isLocalHost
    ? "http://localhost:3000"
    : RAILWAY_BACKEND_URL.replace(/\/+$/, "");
})();
