export function requiredEnv(key: "MONGO_URI" | "JWT_SECRET"): string {
  const value = process.env[key];
  if (!value) throw new Error(key + " is required");
  return value;
}
