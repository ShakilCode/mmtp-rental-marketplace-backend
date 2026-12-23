// Import the createClient function from the official Supabase JavaScript package.
// We use this function to connect our Node.js backend to our Supabase project.
import { createClient } from "@supabase/supabase-js";

// Create a Supabase client.
//
// createClient() requires two important values:
//
// 1. SUPABASE_URL:
//    The URL that identifies our Supabase project.
//
// 2. SUPABASE_SERVICE_ROLE_KEY:
//    A private server-side key that allows our backend to perform
//    privileged operations, such as uploading and deleting product images.
//
// process.env reads these values from the backend environment variables (.env).
//
// IMPORTANT:
// Never expose the Service Role Key in frontend code or public repositories.
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Export the configured Supabase client.
//
// Other backend files, such as product controllers, can import this client
// instead of creating a new Supabase connection every time.
//
// Example:
// import supabase from "../config/supabase.js";
//
// We use "default" because this file exports one main value.
export default supabase;