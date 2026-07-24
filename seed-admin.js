const admin = require('firebase-admin');

process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';

admin.initializeApp({
  projectId: 'iic-events-prod'
});

async function seed() {
  try {
    const user = await admin.auth().createUser({
      email: 'admin@vit.ac.in',
      password: 'password123',
      displayName: 'Super Admin'
    });
    
    await admin.auth().setCustomUserClaims(user.uid, { role: 'super_admin' });
    
    await admin.firestore().collection('users').doc(user.uid).set({
      uid: user.uid,
      email: 'admin@vit.ac.in',
      name: 'Super Admin',
      role: 'super_admin',
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    console.log('✅ Successfully created Super Admin account in Emulator!');
    console.log('Email: admin@vit.ac.in');
    console.log('Password: password123');
  } catch (err) {
    if (err.code === 'auth/email-already-exists') {
        console.log('Admin user already exists. Try logging in with admin@vit.ac.in');
    } else {
        console.error('Error seeding admin:', err);
    }
  }
}

seed();
