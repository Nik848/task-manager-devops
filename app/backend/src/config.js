import "dotenv/config";

export const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  corsOrigin: process.env.CORS_ORIGIN
    ? (process.env.CORS_ORIGIN.trim() === "*" ? "*" : process.env.CORS_ORIGIN.split(",").map((s) => s.trim()))
    : ["http://localhost:5173", "http://localhost:8080", "http://localhost"],
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  adminName: process.env.ADMIN_NAME || "Admin",
  logLevel: process.env.LOG_LEVEL || "info",
  nodeEnv: process.env.NODE_ENV || "development",
};
