import fs from 'fs';

let envContent = fs.readFileSync('.env.local', 'utf-8');

envContent = envContent.replace(
  /aws-0-us-east-1\.pooler\.supabase\.com/g,
  'aws-0-ap-northeast-1.pooler.supabase.com'
);

fs.writeFileSync('.env.local', envContent, 'utf-8');
console.log('✅ Updated .env.local with aws-0-ap-northeast-1.pooler.supabase.com');
