import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";

const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const rawAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const rawServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!rawUrl || !rawAnonKey || !rawServiceKey) {
  throw new Error(
    "Missing env vars. Need NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY."
  );
}

// After the check above, these are plain strings everywhere in this file
const url: string = rawUrl;
const anonKey: string = rawAnonKey;
const serviceKey: string = rawServiceKey;

export type Db = SupabaseClient<Database>;

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

// The all-powerful client. Used ONLY to set up and clean up test data.
export const admin: Db = createClient<Database>(url, serviceKey, noSession);

// A client signed in as a real person. It obeys every rule, like the browser does.
export async function signedInAs(email: string, password: string): Promise<Db> {
  const db: Db = createClient<Database>(url, anonKey, noSession);
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`);
  return db;
}

// A client with nobody signed in, like a stranger visiting the site.
export function anonymous(): Db {
  return createClient<Database>(url, anonKey, noSession);
}