import fs from 'fs';

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

const dbUrl = process.env.DATABASE_URL;
const directUrl = process.env.DIRECT_URL;
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

console.log('NEXT_PUBLIC_SUPABASE_URL:', supabaseUrl);

// Check project ref from SUPABASE_URL
const refMatch = supabaseUrl?.match(/https:\/\/([a-z0-9]+)\.supabase\.co/);
const detectedRef = refMatch ? refMatch[1] : 'unknown';
console.log('Detected project ref from Supabase URL:', detectedRef);

// Safely inspect parts of DATABASE_URL
console.log('DATABASE_URL starts with:', dbUrl?.slice(0, 40));
console.log('DIRECT_URL starts with:', directUrl?.slice(0, 40));
