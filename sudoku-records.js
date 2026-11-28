const firebaseConfig = {
    apiKey: 'AIzaSyDiVmVW8IS4TJ8kn8OhDQT20Zq8ow69ugU',
    authDomain: 'anton-f0f0e.firebaseapp.com',
    projectId: 'anton-f0f0e',
    storageBucket: 'anton-f0f0e.firebasestorage.app',
    messagingSenderId: '763505161588',
    appId: '1:763505161588:web:1c9c7cbec0a47a0d73a821',
};

let services;
let anonymousSignIn;

function getFirebaseServices() {
    services ??= Promise.all([
        import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js'),
        import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore-lite.js'),
    ]).then(([appModule, authModule, firestore]) => {
        const app = appModule.initializeApp(firebaseConfig);
        return {
            auth: authModule.getAuth(app),
            signIn: authModule.signInAnonymously,
            database: firestore.getFirestore(app),
            firestore,
        };
    });
    return services;
}

async function authenticateGuest(auth, signIn) {
    await auth.authStateReady();
    if (auth.currentUser) return;
    anonymousSignIn ??= signIn(auth).finally(() => {
        anonymousSignIn = undefined;
    });
    await anonymousSignIn;
}

export async function prepareSudokuGuest() {
    const firebase = await getFirebaseServices();
    await authenticateGuest(firebase.auth, firebase.signIn);
    return firebase;
}

function bestTime(value) {
    return Number.isSafeInteger(value) && value > 0 ? value : Infinity;
}

export async function readSudokuRecord(puzzleId) {
    const { database, firestore } = await getFirebaseServices();
    const record = firestore.doc(database, 'sudokuRecords', puzzleId);
    const snapshot = await firestore.getDoc(record);
    return bestTime(snapshot.data()?.durationMs);
}

export async function submitSudokuTime(puzzleId, durationMs, knownBest) {
    const { auth, signIn, database, firestore } = await getFirebaseServices();
    const record = firestore.doc(database, 'sudokuRecords', puzzleId);
    const readBest = async () => bestTime((await firestore.getDoc(record)).data()?.durationMs);

    if (durationMs >= knownBest) {
        const current = await readBest();
        if (durationMs >= current) return { best: current, newRecord: false };
    }

    await authenticateGuest(auth, signIn);
    try {
        // Firestore rules allow an update only if it improves the stored time.
        await firestore.setDoc(record, { durationMs });
    } catch (error) {
        if (error.code !== 'permission-denied') throw error;

        const current = await readBest();
        if (durationMs < current) throw error;
        return { best: current, newRecord: false };
    }
    return { best: durationMs, newRecord: true };
}
