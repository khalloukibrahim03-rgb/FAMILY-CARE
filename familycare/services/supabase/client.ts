// Supabase client: anon key only, sessions in the device secure store.
import { createClient } from "@supabase/supabase-js";

import { getAppConfig } from "../config";
import type { Database } from "./database.types";
import { LargeSecureStore } from "./storage";

export const supabase = createClient<Database>(
  getAppConfig().supabaseUrl,
  getAppConfig().supabaseAnonKey,
  {
    auth: {
      storage: new LargeSecureStore(),
      autoRefreshToken: true,
      persistSession: true,
      // native app: URLs are handled explicitly by the auth feature
      detectSessionInUrl: false,
    },
  },
);
