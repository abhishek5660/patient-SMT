// Runs every *.test.js file one after another and fails if any of them fails.
// Usage: npm test   (a MongoDB must be running; set MONGO_TEST_URI if it is not on localhost)
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const only = process.argv[2];
const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js') && (!only || f.includes(only))).sort();
let bad = 0;
for (const file of files) {
    console.log(`\n=== ${file}`);
    const result = spawnSync('node', [path.join(__dirname, file)], { stdio: 'inherit' });
    if (result.status !== 0) bad += 1;
}
console.log(bad ? `\n${bad} of ${files.length} test files FAILED` : `\nAll ${files.length} test files passed`);
process.exit(bad ? 1 : 0);
