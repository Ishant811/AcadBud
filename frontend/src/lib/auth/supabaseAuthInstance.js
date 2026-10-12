import { createSupabaseAuthClient } from "./supabaseAuthClient.js";
import {
  SUPABASE_AUTH_PUBLISHABLE_KEY,
  SUPABASE_AUTH_URL,
} from "./config.js";

export const supabaseAuth = createSupabaseAuthClient({
  url: SUPABASE_AUTH_URL,
  publishableKey: SUPABASE_AUTH_PUBLISHABLE_KEY,
});
