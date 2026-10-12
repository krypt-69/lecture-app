// One-time seed script — populates rosters/CS301 in Firestore.
// Run with: node seed-roster.js
const admin = require('firebase-admin');
const serviceAccount = require('./firebase-admin-key.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

const LECTURER_UID = '6oxPnJbt6HMSBIoAhIwXAKEFXn72';

const roster = {
  courseCode: 'CS301',
  lecturerUid: LECTURER_UID,
  students: [
    { admissionNumber: 'I132/G/13677/24', name: 'Kennedy Kihiu' },
    { admissionNumber: 'I132/G/13678/24', name: 'Alice Wanjiru' },
    { admissionNumber: 'I132/G/13679/24', name: 'Brian Otieno' },
    { admissionNumber: 'I132/G/13680/24', name: 'Carol Muthoni' },
    { admissionNumber: 'I132/G/13681/24', name: 'David Kamau' },
  ],
};

(async () => {
  try {
    await db.collection('rosters').doc('CS301').set(roster);
    console.log('[OK] rosters/CS301 written with', roster.students.length, 'students');
    process.exit(0);
  } catch (e) {
    console.error('[FAIL]', e.message);
    process.exit(1);
  }
})();
