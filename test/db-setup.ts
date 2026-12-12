import { testDatabaseUrl } from './db-env';

// Runs before each DB test file imports lib/db, so the app talks to the test database.
process.env.DATABASE_URL = testDatabaseUrl();
