// Diagnostic — list attendance documents via Admin SDK
const admin = require('firebase-admin');
const serviceAccount = require('./firebase-admin-key.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

(async () => {
  const snap = await db.collection('attendance').limit(20).get();
  console.log('[INFO] attendance collection size:', snap.size);
  snap.forEach((doc) => {
    console.log('[DOC]', doc.id, '=>', JSON.stringify(doc.data(), null, 2));
  });

  const sessions = await db.collection('sessions').limit(5).get();
  console.log('[INFO] sessions collection size (first 5):', sessions.size);

  const rosters = await db.collection('rosters').limit(5).get();
  console.log('[INFO] rosters collection size (first 5):', rosters.size);

  process.exit(0);
})().catch((e) => {
  console.error('[FAIL]', e.message);
  process.exit(1);
});
