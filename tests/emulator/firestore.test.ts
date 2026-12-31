import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppDatabase } from '../../src/data/db';
import { Repository } from '../../src/data/repository';
import { TABLE_NAMES } from '../../src/domain/schema';
import { SyncEngine, type SyncStatus } from '../../src/sync/engine';
import { createFirestoreRemote } from '../../src/sync/firestoreRemote';
import { member } from '../unit/builders';

const PASSWORD = 'mat-khau-gia';
const WAIT = { timeout: 15_000, interval: 100 };
const cleanups: (() => Promise<void> | void)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function signIn(
  email: string,
  isNew: boolean,
): Promise<{ firestore: Firestore; uid: string }> {
  const app: FirebaseApp = initializeApp(
    { apiKey: 'demo', projectId: 'demo-boxing' },
    crypto.randomUUID(),
  );
  cleanups.push(() => deleteApp(app));
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
  const { user } = await (isNew ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(
    auth,
    email,
    PASSWORD,
  );
  return { firestore, uid: user.uid };
}

const newEmail = () => `${crypto.randomUUID()}@example.com`;

async function startDevice(email: string, isNew: boolean) {
  const { firestore, uid } = await signIn(email, isNew);
  const db = new AppDatabase(`emulator-${crypto.randomUUID()}`);
  const statuses: SyncStatus[] = [];
  const engine = new SyncEngine(
    db,
    createFirestoreRemote(firestore, uid),
    (status) => statuses.push(status),
    String,
    () => true,
  );
  cleanups.push(() => db.delete());
  cleanups.push(() => engine.stop());
  return { db, repository: new Repository(db), engine, statuses, uid };
}

describe('đồng bộ qua Firestore', () => {
  it('hai máy cùng tài khoản thấy thay đổi của nhau, kể cả xoá', async () => {
    const email = newEmail();
    const a = await startDevice(email, true);
    await a.repository.save('members', member({ name: 'Có sẵn trên A' }));
    await a.engine.start(a.uid);
    await vi.waitFor(() => expect(a.statuses.at(-1)?.state).toBe('synced'), WAIT);

    const b = await startDevice(email, false);
    await b.engine.start(b.uid);
    await vi.waitFor(
      async () => expect((await b.db.members.get('m1'))?.name).toBe('Có sẵn trên A'),
      WAIT,
    );

    await b.repository.save('members', member({ name: 'Sửa trên B' }));
    await vi.waitFor(
      async () => expect((await a.db.members.get('m1'))?.name).toBe('Sửa trên B'),
      WAIT,
    );

    await a.repository.remove('members', ['m1']);
    await vi.waitFor(async () => expect((await b.db.members.get('m1'))?.deleted).toBe(1), WAIT);
  });

  it('tắt máy rồi mở lại vẫn nhận đủ thay đổi trong lúc vắng', async () => {
    const email = newEmail();
    const a = await startDevice(email, true);
    await a.engine.start(a.uid);
    const b = await startDevice(email, false);
    await b.engine.start(b.uid);
    await vi.waitFor(() => expect(b.statuses.at(-1)?.state).toBe('synced'), WAIT);
    b.engine.stop();

    await a.repository.save('members', member({ name: 'Thêm lúc B tắt' }));
    await vi.waitFor(async () => expect((await a.db.members.get('m1'))?.dirty).toBe(0), WAIT);

    const { firestore } = await signIn(email, false);
    const restarted = new SyncEngine(
      b.db,
      createFirestoreRemote(firestore, b.uid),
      () => undefined,
      String,
      () => true,
    );
    cleanups.push(() => restarted.stop());
    await restarted.start(b.uid);
    await vi.waitFor(
      async () => expect((await b.db.members.get('m1'))?.name).toBe('Thêm lúc B tắt'),
      WAIT,
    );
  });
});

describe('quy tắc bảo mật', () => {
  const record = (updatedAt: number) => ({
    table: 'members',
    id: 'm1',
    updatedAt,
    data: { name: 'Em Thử' },
    syncedAt: serverTimestamp(),
  });

  it('tài khoản khác không đọc, không ghi được', async () => {
    const owner = await signIn(newEmail(), true);
    const path = ['users', owner.uid, 'records', 'members__m1'] as const;
    await setDoc(doc(owner.firestore, ...path), record(10));

    const stranger = await signIn(newEmail(), true);
    await expect(getDoc(doc(stranger.firestore, ...path))).rejects.toThrow();
    await expect(setDoc(doc(stranger.firestore, ...path), record(20))).rejects.toThrow();
  });

  it('nhận mọi bảng của ứng dụng', async () => {
    const { firestore, uid } = await signIn(newEmail(), true);
    for (const table of TABLE_NAMES)
      await setDoc(doc(firestore, 'users', uid, 'records', `${table}__m1`), {
        ...record(10),
        table,
      });
  });

  it('chặn bản cũ đè bản mới, dữ liệu sai dạng và xoá hẳn', async () => {
    const { firestore, uid } = await signIn(newEmail(), true);
    const reference = doc(firestore, 'users', uid, 'records', 'members__m1');
    await setDoc(reference, record(10));
    await expect(setDoc(reference, record(9))).rejects.toThrow();
    await expect(setDoc(reference, { ...record(11), table: 'khac' })).rejects.toThrow();
    await expect(setDoc(reference, { ...record(11), extra: true })).rejects.toThrow();
    await expect(deleteDoc(reference)).rejects.toThrow();
    await setDoc(reference, record(11));
    expect((await getDoc(reference)).data()?.updatedAt).toBe(11);
  });
});
