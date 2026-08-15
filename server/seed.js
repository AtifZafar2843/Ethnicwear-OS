const { resetDb } = require('./db');

function seed() {
  // Resets database to a completely clean, fresh state
  resetDb();
  console.log('Database reset to clean state (zero dummy entries)! Ready for fresh business setup.');
}

seed();
