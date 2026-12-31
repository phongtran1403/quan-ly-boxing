import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppDatabase } from '../../src/data/db';
import { Repository } from '../../src/data/repository';
import type { Access } from '../../src/domain/access';
import { FIRST_COACH_ID } from '../../src/domain/defaults';
import type { Payroll, Revenue } from '../../src/domain/schema';
import {
  RejectedError,
  SyncEngine,
  type Branch,
  type RemoteRecord,
  type RemoteStore,
  type SyncStatus,
} from '../../src/sync/engine';
import { parseFirebaseConfig } from '../../src/sync/firebaseConfig';
import { keepWatching, RETRY_MS } from '../../src/sync/retry';
import { coach, member, revenue } from '../builders';

interface Listener {
  branch: Branch;
  onBatch: (records: RemoteRecord[], cursor: number, live: boolean) => void;
  onError: (error: unknown) => void;
}

/** Máy chủ giả trong bộ nhớ, cùng quy tắc với bản Firestore. */
class FakeServer implements RemoteStore {
  readonly records = new Map<string, RemoteRecord & { branch: Branch; syncedAt: number }>();
  private readonly listeners = new Set<Listener>();
  private clock = 1_000_000_000;
  online = true;

  subscribe: RemoteStore['subscribe'] = (branch, since, onBatch, onError) => {
    const listener = { branch, onBatch, onError };
    this.listeners.add(listener);
    queueMicrotask(() => {
      const batch = [...this.records.values()].filter(
        (record) => record.branch === branch && record.syncedAt > since,
      );
      onBatch(batch, Math.max(0, ...batch.map((record) => record.syncedAt)), true);
    });
    return () => this.listeners.delete(listener);
  };

  async push(branch: Branch, record: RemoteRecord): Promise<void> {
    if (!this.online) throw new Error('mất mạng');
    const key = `${record.table}__${record.id}`;
    const existing = this.records.get(key);
    if (existing && existing.updatedAt >= record.updatedAt) return;
    if (record.table === 'revenues' && this.isLocked(record.data as unknown as Revenue))
      throw new RejectedError('tháng đã khoá');
    this.clock += 1;
    const stored = { ...structuredClone(record), branch, syncedAt: this.clock };
    this.records.set(key, stored);
    for (const listener of this.listeners)
      if (listener.branch === branch) listener.onBatch([stored], stored.syncedAt, true);
  }

  async read(_branch: Branch, table: string, id: string): Promise<RemoteRecord | null> {
    return this.records.get(`${table}__${id}`) ?? null;
  }

  private isLocked({ month, coachId }: Revenue): boolean {
    const payroll = this.records.get(`payrolls__${month}_${coachId}`);
    return (payroll?.data as Payroll | undefined)?.paid === true;
  }

  breakListeners(): void {
    const broken = [...this.listeners];
    this.listeners.clear();
    broken.forEach((listener) => listener.onError(new Error('kênh nghe bị đóng')));
  }
}

interface Device {
  db: AppDatabase;
  repository: Repository;
  engine: SyncEngine;
  statuses: SyncStatus[];
}

const devices: Device[] = [];
const ADMIN = { isAdmin: true, coachId: null };

function device(
  server: RemoteStore,
  {
    access = ADMIN,
    isOnline = () => true,
  }: { access?: Pick<Access, 'isAdmin' | 'coachId'>; isOnline?: () => boolean } = {},
): Device {
  const db = new AppDatabase(`sync-${crypto.randomUUID()}`);
  const statuses: SyncStatus[] = [];
  const created = {
    db,
    repository: new Repository(db),
    engine: new SyncEngine(db, server, access, (status) => statuses.push(status), String, isOnline),
    statuses,
  };
  devices.push(created);
  return created;
}

afterEach(async () => {
  for (const { engine, db } of devices.splice(0)) {
    await engine.stop();
    await db.delete();
  }
});

describe('đồng bộ', () => {
  it('đưa thay đổi từ máy này sang máy kia ngay khi đang mở', async () => {
    const server = new FakeServer();
    const [a, b] = [device(server), device(server)];
    a.engine.start();
    b.engine.start();

    await a.repository.save('members', member({ name: 'Tạo trên A' }));
    await vi.waitFor(async () => expect((await b.db.members.get('m1'))?.name).toBe('Tạo trên A'));

    await b.repository.save('members', member({ name: 'Sửa trên B' }));
    await vi.waitFor(async () => expect((await a.db.members.get('m1'))?.name).toBe('Sửa trên B'));

    await a.repository.remove('members', ['m1']);
    await vi.waitFor(async () => expect((await b.db.members.get('m1'))?.deleted).toBe(1));
    await vi.waitFor(async () => expect((await b.db.members.get('m1'))?.dirty).toBe(0));
  });

  it('đẩy dữ liệu có sẵn trong máy khi bật đồng bộ lần đầu', async () => {
    const server = new FakeServer();
    const a = device(server);
    await a.repository.save('members', member());
    a.engine.start();
    await vi.waitFor(() => expect(server.records.size).toBe(1));
    await vi.waitFor(() => expect(a.statuses.at(-1)?.state).toBe('synced'));
  });

  it('biết là đã tải xong, kể cả khi phòng tập chưa có gì', async () => {
    const a = device(new FakeServer());
    expect(await a.db.readMeta('cursor:shared')).toBeUndefined();
    a.engine.start();
    await vi.waitFor(async () => expect(await a.db.readMeta('cursor:shared')).toBe(0));
  });

  it('sửa khi mất mạng: lần sửa sau cùng thắng, bất kể máy nào lên mạng trước', async () => {
    const server = new FakeServer();
    const [a, b] = [device(server), device(server)];
    vi.spyOn(Date, 'now').mockReturnValueOnce(1000);
    await a.repository.save('members', member({ name: 'Sửa trước trên A' }));
    vi.spyOn(Date, 'now').mockReturnValueOnce(2000);
    await b.repository.save('members', member({ name: 'Sửa sau trên B' }));
    vi.restoreAllMocks();

    b.engine.start();
    await vi.waitFor(() => expect(server.records.size).toBe(1));
    a.engine.start();
    await vi.waitFor(async () =>
      expect((await a.db.members.get('m1'))?.name).toBe('Sửa sau trên B'),
    );
    expect(server.records.get('members__m1')?.data.name).toBe('Sửa sau trên B');
  });

  it('nhập cùng file Excel ở máy thứ hai không đè chỉnh sửa của máy thứ nhất', async () => {
    const server = new FakeServer();
    const [a, b] = [device(server), device(server)];
    const file = {
      members: [member()],
      packages: [],
      revenues: [],
      settlements: [],
      shifts: [],
      warnings: [],
    };
    await a.repository.importData(file);
    await a.repository.save('members', member({ phone: '0911111111' }));
    a.engine.start();
    await vi.waitFor(() => expect(server.records.size).toBe(1));

    await b.repository.importData(file);
    b.engine.start();
    await vi.waitFor(async () => expect((await b.db.members.get('m1'))?.phone).toBe('0911111111'));
    expect(server.records.get('members__m1')?.data.phone).toBe('0911111111');
  });

  it('mất mạng thì chờ, có mạng lại thì đẩy tiếp', async () => {
    const server = new FakeServer();
    let online = false;
    const a = device(server, { isOnline: () => online });
    a.engine.start();
    await a.repository.save('members', member());
    await vi.waitFor(() => expect(a.statuses.at(-1)).toEqual({ state: 'offline', count: 1 }));
    expect(server.records.size).toBe(0);

    online = true;
    a.engine.wake();
    await vi.waitFor(() => expect(server.records.size).toBe(1));
  });

  it('máy chủ lỗi thì báo lỗi, giữ dữ liệu và thử lại được', async () => {
    const server = new FakeServer();
    server.online = false;
    const a = device(server);
    a.engine.start();
    await a.repository.save('members', member());
    await vi.waitFor(() => expect(a.statuses.at(-1)?.state).toBe('error'));
    expect((await a.db.members.get('m1'))?.dirty).toBe(1);

    server.online = true;
    a.engine.wake();
    await vi.waitFor(() => expect(server.records.size).toBe(1));
  });

  it('kênh nghe bị đóng thì mở lại và không sót thay đổi', async () => {
    const server = new FakeServer();
    const [a, b] = [device(server), device(server)];
    a.engine.start();
    b.engine.start();
    server.breakListeners();
    a.engine.wake();
    await a.repository.save('members', member());
    await vi.waitFor(() => expect(server.records.size).toBe(1));
    b.engine.wake();
    await vi.waitFor(async () => expect(await b.db.members.count()).toBe(1));
  });

  it('bỏ qua bản ghi hỏng trên máy chủ', async () => {
    const server = new FakeServer();
    await server.push('shared', {
      table: 'members',
      id: 'bad',
      updatedAt: 5,
      data: { id: 'bad' },
    });
    await server.push('shared', {
      table: 'members',
      id: 'm1',
      updatedAt: 5,
      data: { ...member({ updatedAt: 5 }) },
    });
    const a = device(server);
    a.engine.start();
    await vi.waitFor(async () => expect(await a.db.members.count()).toBe(1));
  });
});

describe('nhiều huấn luyện viên', () => {
  const synced = (item: Device) =>
    vi.waitFor(() => expect(item.statuses.at(-1)?.state).toBe('synced'));

  it('HLV chỉ nhận phần dùng chung và sổ của chính mình', async () => {
    const server = new FakeServer();
    const admin = device(server);
    await admin.repository.save('members', member());
    await admin.repository.saveCoach(coach({ id: 'hlv-2' }));
    await admin.repository.saveRevenue(revenue({ id: 'r1' }));
    await admin.repository.saveRevenue(revenue({ id: 'r2', coachId: 'hlv-2' }));
    admin.engine.start();
    await synced(admin);

    const staff = device(server, { access: { isAdmin: false, coachId: 'hlv-2' } });
    staff.engine.start();
    await synced(staff);
    await vi.waitFor(async () => expect(await staff.db.members.count()).toBe(1));
    expect((await staff.db.revenues.toArray()).map((row) => row.id)).toEqual(['r2']);
  });

  it('quản trị nhận cả sổ của HLV vừa được thêm từ máy khác', async () => {
    const server = new FakeServer();
    const [a, b] = [device(server), device(server)];
    a.engine.start();
    b.engine.start();
    await synced(b);
    await a.repository.saveCoach(coach({ id: 'hlv-3' }));
    await a.repository.saveRevenue(revenue({ coachId: 'hlv-3' }));
    await vi.waitFor(async () => expect(await b.db.revenues.count()).toBe(1));
  });

  it('lệnh mở tháng tới trước, lệnh khoá tháng tới sau các thay đổi khác', async () => {
    const server = new FakeServer();
    const a = device(server);
    await a.repository.saveRevenue(revenue());
    await a.repository.confirmPaid('2026-12', FIRST_COACH_ID, 1, '2026-12-30');
    a.engine.start();
    await synced(a);
    expect([...server.records.keys()].at(-1)).toBe(`payrolls__2026-12_${FIRST_COACH_ID}`);
    await a.engine.stop();

    await a.repository.reopenMonth('2026-12', FIRST_COACH_ID);
    await a.repository.saveRevenue(revenue({ amount: 5 }));
    const statuses: SyncStatus[] = [];
    const restarted = new SyncEngine(
      a.db,
      server,
      ADMIN,
      (status) => statuses.push(status),
      String,
      () => true,
    );
    restarted.start();
    await vi.waitFor(() => expect(statuses.at(-1)?.state).toBe('synced'));
    expect(server.records.get('revenues__r1')?.data.amount).toBe(5);
    await restarted.stop();
  });

  it('thay đổi bị từ chối không chặn phần còn lại, không mất, và bỏ được', async () => {
    const server = new FakeServer();
    const [a, b] = [device(server), device(server)];
    await a.repository.saveRevenue(revenue());
    a.engine.start();
    await synced(a);
    b.engine.start();
    await vi.waitFor(async () => expect(await b.db.revenues.count()).toBe(1));
    await b.engine.stop();

    // A khoá tháng trong lúc B mất mạng và vẫn sửa tháng đó.
    await a.repository.confirmPaid('2026-12', FIRST_COACH_ID, 1, '2026-12-30');
    await b.repository.saveRevenue(revenue({ amount: 7 }));
    await b.repository.save('members', member());
    await synced(a);

    const statuses: SyncStatus[] = [];
    const restarted = new SyncEngine(
      b.db,
      server,
      ADMIN,
      (status) => statuses.push(status),
      String,
      () => true,
    );
    restarted.start();
    await vi.waitFor(() => expect(statuses.at(-1)).toEqual({ state: 'rejected', count: 1 }));
    expect(server.records.has('members__m1')).toBe(true);
    expect(await b.db.revenues.get('r1')).toMatchObject({ amount: 7, dirty: 1 });

    await restarted.discardRejected();
    expect(await b.db.revenues.get('r1')).toMatchObject({ amount: 1_200_000, dirty: 0 });
    expect(statuses.at(-1)?.state).toBe('synced');
    await restarted.stop();
  });

  it('mở lại tháng thì thay đổi từng bị từ chối tự lên máy chủ', async () => {
    const server = new FakeServer();
    const [a, b] = [device(server), device(server)];
    await a.repository.confirmPaid('2026-12', FIRST_COACH_ID, 1, '2026-12-30');
    a.engine.start();
    await synced(a);
    await b.repository.saveRevenue(revenue());
    b.engine.start();
    await vi.waitFor(() => expect(b.statuses.at(-1)?.state).toBe('rejected'));

    await a.repository.reopenMonth('2026-12', FIRST_COACH_ID);
    await vi.waitFor(() => expect(server.records.has('revenues__r1')).toBe(true));
    await synced(b);
  });
});

describe('nghe máy chủ liên tục', () => {
  const setUp = () => {
    vi.useFakeTimers();
    const close = vi.fn();
    const watch = vi.fn<Parameters<typeof keepWatching>[0]>(() => close);
    const onError = vi.fn();
    const fail = (error: unknown) => watch.mock.lastCall?.[0](error);
    return { close, watch, onError, fail, stop: keepWatching(watch, onError) };
  };

  afterEach(() => vi.useRealTimers());

  it('kênh hỏng thì báo lỗi rồi tự mở kênh mới, hỏng tiếp thì mở tiếp', () => {
    const { close, watch, onError, fail } = setUp();
    for (const round of [1, 2]) {
      fail('từ chối');
      expect(onError).toHaveBeenCalledTimes(round);
      expect(watch).toHaveBeenCalledTimes(round);
      vi.advanceTimersByTime(RETRY_MS);
      expect(close).toHaveBeenCalledTimes(round);
      expect(watch).toHaveBeenCalledTimes(round + 1);
    }
  });

  it('đã dừng thì đóng kênh, không mở lại và không báo lỗi muộn', () => {
    const { close, watch, onError, fail, stop } = setUp();
    fail('mất kết nối');
    stop();
    fail('lỗi đến muộn');
    vi.advanceTimersByTime(RETRY_MS * 2);
    expect(close).toHaveBeenCalledTimes(1);
    expect(watch).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe('mã kết nối Firebase', () => {
  it('đọc được đoạn mã dán nguyên từ trang Firebase', () => {
    const snippet = `
      // Your web app's Firebase configuration
      const firebaseConfig = {
        apiKey: "KEY-123",
        authDomain: "demo.firebaseapp.com",
        projectId: "demo",
        storageBucket: "demo.appspot.com",
        appId: "1:2:web:3"
      };`;
    const config = parseFirebaseConfig(snippet);
    expect(config).toEqual({
      apiKey: 'KEY-123',
      authDomain: 'demo.firebaseapp.com',
      projectId: 'demo',
      appId: '1:2:web:3',
    });
    expect(parseFirebaseConfig(JSON.stringify(config))).toEqual(config);
  });

  it('từ chối đoạn thiếu thông tin', () => {
    expect(parseFirebaseConfig('apiKey: "x"')).toBeNull();
  });
});
