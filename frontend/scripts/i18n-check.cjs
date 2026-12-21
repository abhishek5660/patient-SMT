// Lists every text passed to t('...') in the frontend, and which ones hi.js lacks.
// Run: npm run i18n   (add --list to see the missing texts). Fails when a Hindi text is missing.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'src');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const keys = new Map();
const re = /\bt\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
for (const file of walk(root).filter((f) => /\.(jsx?|cjs)$/.test(f) && !f.includes('i18n\\hi.js') && !f.includes('i18n/hi.js'))) {
  const src = fs.readFileSync(file, 'utf8');
  let m;
  while ((m = re.exec(src))) {
    const key = m[2].replace(/\\'/g, "'").replace(/\\"/g, '"');
    if (key.includes('${')) continue;
    if (!keys.has(key)) keys.set(key, path.relative(root, file));
  }
}
// Texts that reach t() through a variable
const dynamic = [
  'You already asked for a refill today. The doctor has been told.', 'None of these medicines is ending soon', 'This doctor account no longer exists', 'Prescription not found',
  'On foot', 'Bike or auto', 'Car or bus',
  'Allow the microphone to speak your symptoms', 'No microphone was found', 'Voice typing needs an internet connection', 'This language is not supported for voice typing on this device',
  'Overview', 'Home', 'My Token', 'Token', 'Appointments', 'Visits', 'Prescriptions', 'Reports', 'Billing', 'Profile Settings',
  'Appointment Confirmed', 'Waiting', 'Your Turn Approaching', 'Your Turn', 'Consultation In Progress', 'Called', 'In Consultation', 'Completed', 'Cancelled', 'No-Show',
  'Patient', 'Patient Portal', 'Doctor Portal',
  'all', 'upcoming', 'past', 'pending', 'scheduled', 'completed', 'cancelled', 'no-show', 'approved',
  'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun',
  'Your visit is booked. The live queue opens on the day of your appointment.', 'Please wait. We will tell you about 15 minutes before your turn.',
  'Your turn is expected in about 15 minutes. Please be ready.', 'Your token is now active. Please proceed for your consultation.', 'You are with the doctor.',
  'Your visit is complete.', 'This appointment was cancelled.', 'You were marked as not present. Please contact the front desk.',
  'Book and manage appointments', 'Prescriptions and reports in one place', 'Dedicated patient, doctor and admin portals',
  'Family Members', 'Mother', 'Father', 'Husband', 'Wife', 'Son', 'Daughter', 'Brother', 'Sister', 'Grandparent', 'Other', 'Male', 'Female', 'Age', 'Gender', 'Enter the name of your family member', 'Choose how they are related to you', 'Enter an age between 0 and 120', 'Cancel their upcoming visits first', 'You can add up to 10 family members', 'Family member not found', 'Map', 'Hospitals', 'Medical stores', 'Blood banks', 'Blood Donors', 'Emergency Card', 'Health Camps', 'Health camps', 'Find a doctor', 'Clinic visit', 'Video call', 'Allergies', 'Medical conditions', 'Contact Name', 'Contact Phone', 'Relation', 'Enter both blood pressure numbers', 'The upper blood pressure must be higher than the lower one', 'Enter at least one reading', 'Choose when the sugar was checked', 'Enter a valid date and time', 'The time cannot be in the future', 'Readings older than a year cannot be added', 'You have reached the limit of saved readings. Delete some old ones first.', 'Reading not found', 'Low', 'Normal', 'Slightly high', 'High', 'Before eating', 'After a meal', 'Any time',
];
for (const d of dynamic) if (!keys.has(d)) keys.set(d, '(dynamic)');
let dict = {};
const hiFile = path.join(root, 'i18n/hi.js');
if (fs.existsSync(hiFile)) {
  const text = fs.readFileSync(hiFile, 'utf8').replace(/^export default/m, 'module.exports =');
  const m = { exports: {} };
  new Function('module', 'exports', text)(m, m.exports);
  dict = m.exports;
}
const missing = [...keys].filter(([k]) => !(k in dict));
const unused = Object.keys(dict).filter((k) => !keys.has(k));
console.log(`texts: ${keys.size}, translated: ${keys.size - missing.length}, missing: ${missing.length}, unused entries: ${unused.length}`);
if (process.argv.includes('--list')) missing.forEach(([k, f]) => console.log(JSON.stringify(k), '  <-', f));
if (process.argv.includes('--unused')) unused.forEach((k) => console.log('unused:', JSON.stringify(k)));
process.exit(missing.length ? 1 : 0);
