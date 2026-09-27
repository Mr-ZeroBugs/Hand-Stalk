import { config } from "dotenv";

// Local settings take precedence over .env; Vercel's process environment
// remains authoritative because dotenv does not override existing variables.
config({ path: ".env.local" });
config();
