import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

/**
 * Prepares the test database: applies migrations (creating the DB if needed),
 * empties every table, then loads the demo seed.
 * Refuses to run unless the database name ends with "_test".
 */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL!;
  const dbName = new URL(url).pathname.replace(/^\//, '');
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to wipe "${dbName}": the test database name must end with "_test"`);
  }
  const env = { ...process.env, NODE_ENV: 'test', DATABASE_URL: url };
  execSync('npx prisma migrate deploy', { env, stdio: 'inherit' });

  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) {
    await prisma.$executeRawUnsafe(
      `TRUNCATE TABLE ${tables.map((t) => `"public"."${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`,
    );
  }
  await prisma.$disconnect();

  execSync('npx tsx prisma/seed.ts', { env, stdio: 'inherit' });
}
