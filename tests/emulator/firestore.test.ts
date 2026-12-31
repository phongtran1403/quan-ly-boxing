import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Firestore,
} from 'firebase/firestore';
import { execFileSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Firestore as ScriptFirestore, type Call } from '../../apps-script/firestore';
import { AppDatabase } from '../../src/data/db';
import { Repository } from '../../src/data/repository';
import {
  accessOf,
  OWNER_ACCESS,
  type Access,
  type Account,
  type Permission,
} from '../../src/domain/access';
import type { AnyRecord, TableName } from '../../src/domain/schema';
import {
  ledgerOf,
  RejectedError,
  SyncEngine,
  type RemoteStore,
  type SyncStatus,
} from '../../src/sync/engine';
import { createFirestoreRemote } from '../../src/sync/firestoreRemote';
import {
  adjustment,
  attended,
  coach,
  exercise,
  lesson,
  member,
  pack,
  payroll,
  revenue,
  settings,
} from '../unit/builders';
import {
  AUTH_HOST,
  DATABASE,
  FIRESTORE_HOST,
  PROJECT,
  PROJECT_OWNER,
  resetServer,
  seed,
} from './emulator';

const PASSWORD = 'mat-khau-gia';
const WAIT = { timeout: 15_000, interval: 100 };
const cleanups: (() => Promise<unknown>)[] = [];

beforeEach(resetServer);

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** Một người đang đăng nhập trên một máy. */
interface Person {
  uid: string;
  email: string;
  firestore: Firestore;
  store: RemoteStore;
}

async function signIn(email: string, isNew = false): Promise<Person> {
  const app = initializeApp({ apiKey: 'demo', projectId: PROJECT }, crypto.randomUUID());
  cleanups.push(() => deleteApp(app));
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${AUTH_HOST}`, { disableWarnings: true });
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
  const enter = isNew ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
  const { user } = await enter(auth, email, PASSWORD);
  return { uid: user.uid, email, firestore, store: createFirestoreRemote(firestore) };
}

const signUp = () => signIn(`${crypto.randomUUID()}@example.com`, true);

const claim = (person: Person) =>
  setDoc(doc(person.firestore, 'gym/main'), { owner: person.uid, createdAt: serverTimestamp() });

/** Phòng tập mới, trả về chủ của nó. */
async function openGym(): Promise<Person> {
  const owner = await signUp();
  await claim(owner);
  return owner;
}

type Grants = Partial<Omit<Account, 'uid' | 'permissions'>> & { allow?: Permission[] };

function accountFor(email: string, { allow = [], ...patch }: Grants = {}): Omit<Account, 'uid'> {
  const permissions = {
    attendance: false,
    extend: false,
    lessons: false,
    members: false,
    packages: false,
  };
  for (const permission of allow) permissions[permission] = true;
  return {
    email,
    coachId: 'hlv-2',
    active: true,
    admin: false,
    rate: 0.3,
    permissions,
    ...patch,
  };
}

const grant = (by: Person, to: Person, grants?: Grants) =>
  setDoc(doc(by.firestore, 'accounts', to.uid), {
    ...accountFor(to.email, grants),
    updatedAt: serverTimestamp(),
  });

/** Tài khoản HLV do quản trị tạo; không nêu quyền nào thì không có quyền nào. */
async function hire(owner: Person, grants?: Grants): Promise<Person> {
  const person = await signUp();
  await grant(owner, person, grants);
  return person;
}

let clock = 1_000;
/** Ghi một bản ghi như ứng dụng vẫn làm, luôn mới hơn những bản đã ghi. */
function write({ store }: Person, table: TableName, record: AnyRecord): Promise<void> {
  const { dirty: _localOnly, ...data } = { ...record, updatedAt: (clock += 1) };
  const branch = 'coachId' in data ? ledgerOf(data.coachId) : 'shared';
  return store.push(branch, { table, id: data.id, updatedAt: data.updatedAt, data });
}

const refused = (attempt: Promise<unknown>) => expect(attempt).rejects.toThrow(RejectedError);
const denied = (attempt: Promise<unknown>) =>
  expect(attempt).rejects.toMatchObject({ code: 'permission-denied' });

describe('phòng tập và tài khoản', () => {
  it('chỉ người đầu tiên nhận được phòng tập', async () => {
    const owner = await openGym();
    const other = await signUp();
    await denied(claim(other));
    await denied(claim(owner));
    await write(owner, 'members', member());
  });

  it('người lạ tự đăng ký được nhưng không đọc, không ghi được gì', async () => {
    const owner = await openGym();
    await write(owner, 'members', member());
    const stranger = await signUp();
    await denied(getDocs(collection(stranger.firestore, 'records')));
    await denied(getDocs(collection(stranger.firestore, 'accounts')));
    await denied(getDocs(collection(stranger.firestore, 'ledgers/hlv-1/records')));
    await refused(write(stranger, 'attendance', attended('2026-12-30')));
    await denied(grant(stranger, stranger, { admin: true }));
  });

  it('HLV xem được quyền của mình nhưng không tự sửa, khoá là mất quyền ngay', async () => {
    const owner = await openGym();
    const trainer = await hire(owner, { allow: ['attendance'] });
    const own = doc(trainer.firestore, 'accounts', trainer.uid);
    expect((await getDoc(own)).data()).toMatchObject({ coachId: 'hlv-2', admin: false });
    await denied(grant(trainer, trainer, { admin: true }));
    await write(trainer, 'attendance', attended('2026-12-30'));

    await grant(owner, trainer, { allow: ['attendance'], active: false });
    await refused(write(trainer, 'attendance', attended('2026-12-31')));
    await denied(getDocs(collection(trainer.firestore, 'records')));
  });

  it('tài khoản toàn quyền làm được như chủ phòng tập', async () => {
    const owner = await openGym();
    const manager = await hire(owner, { admin: true });
    await write(manager, 'settings', settings());
    await write(manager, 'revenues', revenue({ coachId: 'hlv-3' }));
    await hire(manager, { coachId: 'hlv-3' });
    expect((await getDocs(collection(manager.firestore, 'accounts'))).size).toBe(2);
  });

  it('kết quả ghi Google Sheets chỉ quản trị đọc, không ai ghi từ ứng dụng', async () => {
    const owner = await openGym();
    const trainer = await hire(owner);
    const path = 'gym/sheets';
    expect((await getDoc(doc(owner.firestore, path))).exists()).toBe(false);
    await denied(getDoc(doc(trainer.firestore, path)));
    await denied(setDoc(doc(owner.firestore, path), { ok: true }));
  });
});

describe('quyền của HLV với phần dùng chung', () => {
  const samples: [Permission, TableName, AnyRecord][] = [
    ['attendance', 'attendance', attended('2026-12-30')],
    ['lessons', 'lessons', lesson()],
    ['lessons', 'exercises', exercise()],
    ['members', 'members', member()],
    ['packages', 'packages', pack()],
  ];

  it('chỉ ghi được đúng phần được cho phép', async () => {
    const owner = await openGym();
    for (const permission of ['attendance', 'lessons', 'members', 'packages'] as const) {
      const trainer = await hire(owner, { allow: [permission] });
      for (const [needed, table, record] of samples)
        if (needed === permission) await write(trainer, table, record);
        else await refused(write(trainer, table, record));
      await refused(write(trainer, 'settings', settings()));
      await refused(write(trainer, 'coaches', coach()));
    }
  });

  it('không có quyền nào vẫn xem được học viên và giáo án', async () => {
    const owner = await openGym();
    await write(owner, 'members', member());
    const trainer = await hire(owner);
    expect((await getDocs(collection(trainer.firestore, 'records'))).size).toBe(1);
    for (const [, table, record] of samples) await refused(write(trainer, table, record));
  });

  it('xoá học viên và xoá lần đóng tiền là việc của quản trị', async () => {
    const owner = await openGym();
    const trainer = await hire(owner, { allow: ['members', 'packages'] });
    await write(trainer, 'members', member());
    await write(trainer, 'packages', pack());
    await refused(write(trainer, 'members', member({ deleted: 1 })));
    await refused(write(trainer, 'packages', pack({ deleted: 1 })));
    await write(owner, 'members', member({ deleted: 1 }));
  });

  it('quyền cộng ngày chỉ đổi được ngày kết thúc', async () => {
    const owner = await openGym();
    const trainer = await hire(owner, { allow: ['extend'] });
    await refused(write(trainer, 'packages', pack()));
    await write(owner, 'packages', pack());
    const extended = {
      endOn: '2027-01-05',
      extensions: [{ id: 'x', on: '2026-12-30', days: 4, reason: 'Nghỉ lễ' }],
    };
    await write(trainer, 'packages', pack(extended));
    await refused(write(trainer, 'packages', pack({ ...extended, amount: 1 })));
  });
});

describe('sổ hoa hồng của từng HLV', () => {
  const mine = { coachId: 'hlv-2' };

  it('mỗi HLV chỉ đọc được sổ của mình', async () => {
    const owner = await openGym();
    const trainer = await hire(owner);
    await write(owner, 'revenues', revenue(mine));
    await write(owner, 'revenues', revenue({ coachId: 'hlv-3' }));
    const read = (person: Person, id: string) =>
      getDocs(collection(person.firestore, `ledgers/${id}/records`));
    expect((await read(trainer, 'hlv-2')).size).toBe(1);
    await denied(read(trainer, 'hlv-3'));
    expect((await read(owner, 'hlv-3')).size).toBe(1);
  });

  it('HLV được ghi đóng tiền thì chỉ ghi vào sổ của mình, đúng tỉ lệ được đặt', async () => {
    const owner = await openGym();
    const trainer = await hire(owner, { allow: ['packages'] });
    await write(trainer, 'revenues', revenue(mine));
    await refused(write(trainer, 'revenues', revenue({ ...mine, rate: 0.9 })));
    await refused(write(trainer, 'revenues', revenue({ coachId: 'hlv-3' })));
    const watcher = await hire(owner);
    await refused(write(watcher, 'revenues', revenue({ ...mine, id: 'r2' })));
  });

  it('khoản chi của HLV phải chờ quản trị duyệt, duyệt rồi thì không tự sửa được', async () => {
    const owner = await openGym();
    const trainer = await hire(owner);
    const expense = adjustment(mine);
    await refused(write(trainer, 'adjustments', { ...expense, status: 'approved' }));
    await write(trainer, 'adjustments', expense);
    await write(trainer, 'adjustments', { ...expense, amount: 300_000 });
    await refused(write(trainer, 'adjustments', { ...expense, status: 'approved' }));
    await write(owner, 'adjustments', { ...expense, status: 'approved' });
    await refused(write(trainer, 'adjustments', { ...expense, amount: 900_000 }));
    await refused(write(trainer, 'adjustments', { ...expense, deleted: 1 }));
    await refused(write(trainer, 'adjustments', { ...expense, id: 'a2', kind: 'bonus' }));
  });

  it('khoản trừ do chính HLV trả lời và không đổi được số tiền', async () => {
    const owner = await openGym();
    const trainer = await hire(owner);
    const deduction = adjustment({ ...mine, kind: 'deduction', amount: 1_000_000 });
    await refused(write(trainer, 'adjustments', deduction));
    await write(owner, 'adjustments', deduction);
    const approved = { ...deduction, status: 'approved', decidedOn: '2026-12-30' } as const;
    await refused(write(trainer, 'adjustments', { ...approved, amount: 1 }));
    await refused(write(trainer, 'adjustments', { ...approved, month: '2027-05' }));
    await write(trainer, 'adjustments', approved);
    await refused(write(trainer, 'adjustments', { ...approved, status: 'rejected' }));
  });

  it('đã nhận tiền thì khoá cả tháng cho tới khi quản trị mở lại', async () => {
    const owner = await openGym();
    const trainer = await hire(owner, { allow: ['packages'] });
    const paid = payroll({ ...mine, paid: true, paidOn: '2026-12-31', paidAmount: 360_000 });
    await write(owner, 'revenues', revenue(mine));
    await refused(write(trainer, 'payrolls', { ...paid, workedDays: 30, totalDays: 30 }));
    await write(trainer, 'payrolls', paid);

    for (const person of [owner, trainer]) {
      await refused(write(person, 'revenues', revenue({ ...mine, amount: 9_000_000 })));
      await refused(write(person, 'revenues', revenue({ ...mine, id: 'r2' })));
      await refused(write(person, 'payrolls', { ...paid, paidAmount: 9_000_000 }));
    }
    await refused(write(trainer, 'payrolls', { ...paid, paid: false }));

    // Khoản chi muộn vẫn gửi được, nhưng duyệt thì phải tính vào tháng còn mở.
    const late = adjustment(mine);
    await write(trainer, 'adjustments', late);
    await refused(write(owner, 'adjustments', { ...late, status: 'approved' }));
    await write(owner, 'adjustments', { ...late, status: 'approved', month: '2027-01' });

    await write(owner, 'payrolls', { ...paid, paid: false, paidOn: null, paidAmount: null });
    await write(owner, 'revenues', revenue({ ...mine, amount: 1_500_000 }));
    await write(trainer, 'payrolls', paid);
  });

  it('HLV không xác nhận thay người khác', async () => {
    const owner = await openGym();
    const trainer = await hire(owner);
    await refused(write(trainer, 'payrolls', payroll({ coachId: 'hlv-3', paid: true })));
  });
});

describe('dạng dữ liệu', () => {
  const record = (updatedAt: number) => ({
    table: 'members',
    id: 'm1',
    updatedAt,
    data: { id: 'm1', name: 'Em Thử', deleted: 0 },
    syncedAt: serverTimestamp(),
  });

  it('chặn bản cũ đè bản mới, dữ liệu sai dạng và xoá hẳn', async () => {
    const { firestore } = await openGym();
    const reference = doc(firestore, 'records/members__m1');
    await setDoc(reference, record(10));
    await denied(setDoc(reference, record(9)));
    await denied(setDoc(reference, { ...record(11), table: 'khac' }));
    await denied(setDoc(reference, { ...record(11), extra: true }));
    await denied(setDoc(reference, { ...record(11), syncedAt: new Date(0) }));
    await denied(setDoc(doc(firestore, 'records/members__m2'), record(11)));
    await denied(deleteDoc(reference));
    await setDoc(reference, record(11));
    expect((await getDoc(reference)).data()?.updatedAt).toBe(11);
  });

  it('dữ liệu của bản 1.x: chỉ chính chủ đọc được, không ghi thêm', async () => {
    const owner = await openGym();
    const path = `users/${owner.uid}/records/members__m1`;
    await seed(path, { table: 'members' });
    expect((await getDoc(doc(owner.firestore, path))).exists()).toBe(true);
    await denied(setDoc(doc(owner.firestore, path), record(10)));
    await denied(getDoc(doc((await signUp()).firestore, path)));
  });
});

describe('bản ghi Google Sheets lúc 02:00', () => {
  /** Apps Script gọi mạng kiểu chờ, nên ở đây cũng phải chờ. */
  const call: Call = (method, path, body) =>
    JSON.parse(
      execFileSync(
        'curl',
        [
          ...['--silent', '--fail-with-body', '--request', method.toUpperCase()],
          ...['--header', `Authorization: ${PROJECT_OWNER.Authorization}`],
          ...['--header', 'Content-Type: application/json'],
          ...['--data', JSON.stringify(body), `http://${FIRESTORE_HOST}/v1/${DATABASE}/${path}`],
        ],
        { encoding: 'utf8' },
      ),
    );

  it('đọc đúng bảng, đúng sổ, bỏ bản đã xoá, rồi báo kết quả về ứng dụng', async () => {
    const owner = await openGym();
    await write(owner, 'members', member({ schedule: { '2': '17:30' } }));
    await write(owner, 'members', member({ id: 'm2', deleted: 1 }));
    await write(owner, 'packages', pack({ discount: 0.15 }));
    await write(owner, 'attendance', attended('2025-01-01'));
    await write(owner, 'attendance', attended('2026-12-30'));
    await write(owner, 'revenues', revenue({ coachId: 'hlv-2' }));

    const script = new ScriptFirestore(PROJECT, call);
    expect(script.readTable('members')).toMatchObject([{ id: 'm1', schedule: { '2': '17:30' } }]);
    expect(script.readTable('packages')).toMatchObject([{ discount: 0.15, totalSessions: null }]);
    expect(script.readTable('attendance', { since: '2026-01-01' })).toMatchObject([
      { date: '2026-12-30' },
    ]);
    expect(script.readTable('revenues', { ledger: 'hlv-2' })).toHaveLength(1);
    expect(script.readTable('revenues', { ledger: 'hlv-1' })).toEqual([]);

    script.report({ at: '2026-12-30T19:00:00.000Z', ok: true, message: '' });
    const report = (await getDoc(doc(owner.firestore, 'gym/sheets'))).data();
    expect(report).toMatchObject({ ok: true, message: '' });
    expect(report?.at).toBeInstanceOf(Timestamp);
  });
});

describe('đồng bộ qua Firestore', () => {
  function startDevice(
    { store }: Person,
    access: Access,
    db = new AppDatabase(`emulator-${crypto.randomUUID()}`),
  ) {
    const statuses: SyncStatus[] = [];
    const engine = new SyncEngine(
      db,
      store,
      access,
      (status) => statuses.push(status),
      String,
      () => true,
    );
    cleanups.push(async () => {
      await engine.stop();
      await db.delete();
    });
    engine.start();
    const state = () => statuses.at(-1)?.state;
    return { db, repository: new Repository(db), engine, state };
  }

  it('hai máy cùng tài khoản thấy thay đổi của nhau, kể cả xoá', async () => {
    const owner = await openGym();
    const a = startDevice(owner, OWNER_ACCESS);
    await a.repository.save('members', member({ name: 'Có sẵn trên A' }));
    await vi.waitFor(() => expect(a.state()).toBe('synced'), WAIT);

    const b = startDevice(await signIn(owner.email), OWNER_ACCESS);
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
    const owner = await openGym();
    const a = startDevice(owner, OWNER_ACCESS);
    const b = startDevice(await signIn(owner.email), OWNER_ACCESS);
    await vi.waitFor(() => expect(b.state()).toBe('synced'), WAIT);
    await b.engine.stop();

    await a.repository.save('members', member({ name: 'Thêm lúc B tắt' }));
    await vi.waitFor(async () => expect((await a.db.members.get('m1'))?.dirty).toBe(0), WAIT);

    startDevice(await signIn(owner.email), OWNER_ACCESS, b.db);
    await vi.waitFor(
      async () => expect((await b.db.members.get('m1'))?.name).toBe('Thêm lúc B tắt'),
      WAIT,
    );
  });

  it('HLV nhận phần dùng chung và sổ của mình; điều không được phép thì báo lại', async () => {
    const owner = await openGym();
    const grants: Grants = { allow: ['attendance'] };
    const trainer = await hire(owner, grants);
    const office = startDevice(owner, OWNER_ACCESS);
    await office.repository.save('members', member());
    await office.repository.save('coaches', coach());
    await office.repository.save('revenues', revenue({ id: 'của tôi', coachId: 'hlv-2' }));
    await office.repository.save('revenues', revenue({ id: 'của người khác' }));

    const phone = startDevice(trainer, accessOf(accountFor(trainer.email, grants)));
    await vi.waitFor(async () => {
      expect(await phone.db.members.count()).toBe(1);
      expect(await phone.db.revenues.toCollection().primaryKeys()).toEqual(['của tôi']);
    }, WAIT);

    await phone.repository.setAttendance('2026-12-30', 'm1', true);
    await vi.waitFor(async () => expect(await office.db.attendance.count()).toBe(1), WAIT);

    await phone.repository.save('members', member({ name: 'Sửa trộm' }));
    await vi.waitFor(() => expect(phone.state()).toBe('rejected'), WAIT);
    await phone.engine.discardRejected();
    expect((await phone.db.members.get('m1'))?.name).toBe('Em Thử');
  });
});
