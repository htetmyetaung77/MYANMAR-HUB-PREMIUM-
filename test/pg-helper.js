'use strict';
/* Starts a real embedded PostgreSQL for the smoke test.
   Usage: node test/pg-helper.js <port> <dataDir>
   Prints READY once the `mah_test` database exists; stops on SIGTERM. */
const EmbeddedPostgres = require('embedded-postgres').default;

async function main() {
  const port = Number(process.argv[2]);
  const databaseDir = process.argv[3];
  const pg = new EmbeddedPostgres({
    databaseDir,
    user: 'postgres',
    password: 'test-password',
    port,
    persistent: false,
    autoRehydrateSymlinks: true,
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('mah_test');
  console.log('READY');
  process.on('SIGTERM', async () => {
    try { await pg.stop(); } finally { process.exit(0); }
  });
}
main().catch(e => { console.error(e); process.exit(1); });
