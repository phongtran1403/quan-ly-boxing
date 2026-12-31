import { deleteApp, FirebaseError, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getDocsFromServer,
  getFirestore,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Firestore,
} from 'firebase/firestore';
import { accessOf, accountSchema, OWNER_ACCESS, type Account } from '../domain/access';
import type { Backend } from './backend';
import type { FirebaseConfig } from './firebaseConfig';
import { createFirestoreRemote } from './firestoreRemote';

function connect(config: FirebaseConfig, name?: string) {
  const app = initializeApp(config, name);
  const auth = getAuth(app);
  const firestore = getFirestore(app);
  if (import.meta.env.VITE_FIREBASE_EMULATOR) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
  }
  return { app, auth, firestore };
}

async function claimGym(firestore: Firestore, uid: string): Promise<void> {
  const gym = doc(firestore, 'gym', 'main');
  await runTransaction(firestore, async (transaction) => {
    if (!(await transaction.get(gym)).exists())
      transaction.set(gym, { owner: uid, createdAt: serverTimestamp() });
  });
}

const MAY_ALREADY_EXIST = ['auth/email-already-in-use', 'auth/admin-restricted-operation'];

/** Một phiên Firebase riêng, dùng xong bỏ: tạo tài khoản ở phiên chính sẽ đăng nhập luôn vào nó. */
async function createLogin(
  config: FirebaseConfig,
  email: string,
  password: string,
): Promise<string> {
  const { app, auth } = connect(config, `tao-tai-khoan-${Date.now()}`);
  try {
    const { user } = await createUserWithEmailAndPassword(auth, email, password).catch(
      (error: unknown) => {
        // Đăng nhập đã có sẵn (lần trước chưa kịp ghi quyền, hoặc tạo tay ở trang Firebase):
        // đúng mật khẩu thì dùng tiếp.
        if (error instanceof FirebaseError && MAY_ALREADY_EXIST.includes(error.code))
          return signInWithEmailAndPassword(auth, email, password).catch(() => {
            throw error;
          });
        throw error;
      },
    );
    return user.uid;
  } finally {
    await signOut(auth);
    await deleteApp(app);
  }
}

export function createFirebaseBackend(config: FirebaseConfig): Backend {
  const { app, auth, firestore } = connect(config);
  auth.languageCode = 'vi';

  const saveAccount = ({ uid, ...account }: Account) =>
    setDoc(doc(firestore, 'accounts', uid), { ...account, updatedAt: serverTimestamp() });

  return {
    store: createFirestoreRemote(firestore),

    onUser(listener) {
      onAuthStateChanged(auth, (user) =>
        listener(user && { uid: user.uid, email: user.email ?? '' }),
      );
    },
    async signIn(email, password) {
      await signInWithEmailAndPassword(auth, email, password);
    },
    async signUp(email, password) {
      await createUserWithEmailAndPassword(auth, email, password);
    },
    signOut: () => signOut(auth),
    sendPasswordReset: (email) => sendPasswordResetEmail(auth, email),

    watchAccess(uid, onAccess, onError) {
      let stopAccount: () => void = () => undefined;
      const stopGym = onSnapshot(
        doc(firestore, 'gym', 'main'),
        { includeMetadataChanges: true },
        (gym) => {
          // Chưa hỏi được máy chủ thì chưa kết luận gì.
          if (gym.metadata.fromCache) return;
          if (!gym.exists()) {
            claimGym(firestore, uid).catch(onError);
            return;
          }
          stopAccount();
          if (gym.data().owner === uid) {
            onAccess(OWNER_ACCESS);
            return;
          }
          stopAccount = onSnapshot(
            doc(firestore, 'accounts', uid),
            { includeMetadataChanges: true },
            (snapshot) => {
              if (snapshot.metadata.fromCache) return;
              const account = accountSchema.safeParse(snapshot.data());
              onAccess(account.success && account.data.active ? accessOf(account.data) : null);
            },
            onError,
          );
        },
        onError,
      );
      return () => {
        stopGym();
        stopAccount();
      };
    },

    watchAccounts(onAccounts, onError) {
      return onSnapshot(
        collection(firestore, 'accounts'),
        { includeMetadataChanges: true },
        (snapshot) => {
          if (snapshot.metadata.fromCache) return;
          onAccounts(
            snapshot.docs.flatMap((item) => {
              const account = accountSchema.safeParse(item.data());
              return account.success ? [{ uid: item.id, ...account.data }] : [];
            }),
          );
        },
        onError,
      );
    },

    async createAccount(password, account) {
      await saveAccount({ ...account, uid: await createLogin(config, account.email, password) });
    },
    saveAccount,

    async readSheetsReport() {
      const report = (await getDocFromServer(doc(firestore, 'gym', 'sheets'))).data();
      if (!(report?.at instanceof Timestamp)) return null;
      return {
        at: report.at.toDate(),
        ok: report.ok === true,
        message: String(report.message),
      };
    },

    async readLegacyRecords(uid) {
      const snapshot = await getDocsFromServer(collection(firestore, 'users', uid, 'records'));
      return snapshot.docs.map((item) => {
        const { table, data } = item.data();
        return { table: String(table), data: data as Record<string, unknown> };
      });
    },

    close: () => deleteApp(app),
  };
}
