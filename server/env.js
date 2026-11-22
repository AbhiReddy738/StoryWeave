import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Explicitly resolve server/.env relative to the server directory
const envPath = path.resolve(__dirname, ".env");
const result = dotenv.config({ path: envPath });

if (result.error) {
    console.error(`[ERROR - SERVER] Failed to load .env from ${envPath}:`, result.error.message);
} else {
    const keysCount = Object.keys(result.parsed || {}).length;
    console.log(`[DEBUG - SERVER] Injected env (${keysCount}) from: ${envPath}`);
}

export default process.env;
