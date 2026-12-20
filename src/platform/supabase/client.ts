import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

function readSupabaseEnv(): { url: string; anonKey: string } {
  const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  return { url, anonKey };
}

/**
 * Returns true when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured.
 */
export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = readSupabaseEnv();
  return url.length > 0 && anonKey.length > 0;
}

/**
 * Lazily creates and returns the singleton Supabase client.
 * Throws a descriptive Vietnamese error if required environment variables are missing.
 */
export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) {
    return cachedClient;
  }

  const { url, anonKey } = readSupabaseEnv();
  if (url.length === 0 || anonKey.length === 0) {
    throw new Error(
      'Chưa cấu hình Supabase: vui lòng thêm VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY vào file .env.local.'
    );
  }

  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedClient;
}
