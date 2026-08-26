import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');

try {
  process.loadEnvFile('.env.local');
} catch (e) {}

console.log('Testing PrismaClient with live Supabase database...');

const prisma = new PrismaClient();

async function testPrisma() {
  try {
    const rawResult = await prisma.$queryRaw`SELECT NOW() as db_time, current_database() as db_name`;
    console.log('✅ Prisma $queryRaw succeeded!');
    console.log('Result:', rawResult);

    const users = await prisma.user.findMany({ take: 5 });
    console.log(`✅ Prisma user model query succeeded! Found ${users.length} user(s) in database.`);

    const issues = await prisma.issue.findMany({ take: 5 });
    console.log(`✅ Prisma issue model query succeeded! Found ${issues.length} issue(s) in database.`);
  } catch (err) {
    console.error('❌ Prisma error:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

testPrisma();
