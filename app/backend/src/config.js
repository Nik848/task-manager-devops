import "dotenv/config";

function parseCorsOrigin() {
  if (process.env.CORS_ORIGIN) {
    const raw = process.env.CORS_ORIGIN.trim();
    if (raw === "*") return "*";
    return raw.split(",").map((s) => s.trim());
  }
  // Default for development & Render production
  return (origin, callback) => {
    // Allow requests with no origin (like health checks, server-to-server, curl)
    if (!origin) return callback(null, true);
    // Allow localhost (any port)
    if (/^https?:\/\/localhost(:\d+)?$/.test(origin)) return callback(null, true);
    // Allow any onrender.com origin
    if (/\.onrender\.com$/.test(origin) || origin.includes("render.com")) return callback(null, true);
    // Permissive fallback
    return callback(null, true);
  };
}

export const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  corsOrigin: parseCorsOrigin(),
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  adminName: process.env.ADMIN_NAME || "Admin",
  logLevel: process.env.LOG_LEVEL || "info",
  nodeEnv: process.env.NODE_ENV || "development",
};
