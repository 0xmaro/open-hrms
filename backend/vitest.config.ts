import { defineConfig } from 'vitest/config';
import { config } from 'dotenv';

config();
const testDb = process.env.TEST_DATABASE_URL;
if (!testDb) throw new Error('Set TEST_DATABASE_URL in .env to run the tests');
if (testDb === process.env.DATABASE_URL) throw new Error('TEST_DATABASE_URL must differ from DATABASE_URL');

export default defineConfig({
  test: {
    env: { NODE_ENV: 'test', DATABASE_URL: testDb },
    globalSetup: ['tests/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 120000,
  },
});
