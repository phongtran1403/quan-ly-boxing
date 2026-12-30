import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppDatabase } from '../../src/data/db';
import { Repository } from '../../src/data/repository';
import {
  SyncEngine,
  type RemoteRecord,
  type RemoteStore,
  type SyncStatus,
} from '../../src/sync/engine';
import { parseFirebaseConfig } from '../../src/sync/firebaseConfig';
import { member } from './builders';

/** Máy chủ giả trong bộ nhớ, cùng quy tắc với bản Firestore. */
class FakeServer implements RemoteStore {
  readonly records = new Map<string, RemoteRecord & { syncedAt: number }>();
  private readonly listeners = new Set<{
    since: number;
    onBatch: (records: RemoteRecord[], cursor: number, live: boolean) => void;
    onError: (error: unknown) => void;
  }>();
  private clock = 1_000_000_000;
  online = true;

  subscribe: RemoteStore['subscribe'] = (since, onBatch, onError) => {
    const listener = { since, onBatch, onError };
    this.listeners.add(listener);
    queueMicrotask(() => {
      const batch = [...this.records.values()].filter((record) => record.syncedAt > since);
      onBatch(batch, Math.max(0, ...batch.map((record) => record.syncedAt)), true);
    });
    return () => this.listeners.delete(listener);
  };

  async push(record: RemoteRecord): Promise<void> {
    if (!this.online) throw new Error('mất mạng');
    const key = `${record.table}__${record.id}`;
    const existing = this.records.get(key);
    if (existing && existing.updatedAt >= record.updatedAt) return;
    this.clock += 1;
    const stored = { ...structuredClone(record), syncedAt: this.clock };
    this.records.set(key, stored);
    this.listeners.forEach((listener) => listener.onBatch([stored], stored.syncedAt, true));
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

function device(server: RemoteStore, isOnline = () => true): Device {
  const db = new AppDatabase(`sync-${crypto.randomUUID()}`);
  const statuses: SyncStatus[] = [];
  const created = {
    db,
    repository: new Repository(db),
    engine: new SyncEngine(db, server, (status) => statuses.push(status), String, isOnline),
    statuses,
  };
  devices.push(created);
  return created;
}

afterEach(async () => {
  for (const { engine, db } of devices.splice(0)) {
    engine.stop();
    await db.delete();
  }
});

describe('đồng bộ', () => {
  it('đưa thay đổi từ máy này sang máy kia ngay khi đang mở', async () => {
    const server = new FakeServer();
    const [a, b] = [device(server), device(server)];
    await a.engine.start('u');
    await b.engine.start('u');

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
    await a.engine.start('u');
    await vi.waitFor(() => expect(server.records.size).toBe(1));
    await vi.waitFor(() => expect(a.statuses.at(-1)?.state).toBe('synced'));
  });

  it('sửa khi mất mạng: lần sửa sau cùng thắng, bất kể máy nào lên mạng trước', async () => {
    const server = new FakeServer();
    const [a, b] = [device(server), device(server)];
    vi.spyOn(Date, 'now').mockReturnValueOnce(1000);
    await a.repository.save('members', member({ name: 'Sửa trước trên A' }));
    vi.spyOn(Date, 'now').mockReturnValueOnce(2000);
    await b.repository.save('members', member({ name: 'Sửa sau trên B' }));
    vi.restoreAllMocks();

    await b.engine.start('u');
    await vi.waitFor(() => expect(server.records.size).toBe(1));
    await a.engine.start('u');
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
      payrolls: [],
      shifts: [],
      warnings: [],
    };
    await a.repository.importData(file);
    await a.repository.save('members', member({ phone: '0911111111' }));
    await a.engine.start('u');
    await vi.waitFor(() => expect(server.records.size).toBe(1));

    await b.repository.importData(file);
    await b.engine.start('u');
    await vi.waitFor(async () => expect((await b.db.members.get('m1'))?.phone).toBe('0911111111'));
    expect(server.records.get('members__m1')?.data.phone).toBe('0911111111');
  });

  it('mất mạng thì chờ, có mạng lại thì đẩy tiếp', async () => {
    const server = new FakeServer();
    let online = false;
    const a = device(server, () => online);
    await a.engine.start('u');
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
    await a.engine.start('u');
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
    await a.engine.start('u');
    await b.engine.start('u');
    server.breakListeners();
    a.engine.wake();
    await a.repository.save('members', member());
    await vi.waitFor(() => expect(server.records.size).toBe(1));
    b.engine.wake();
    await vi.waitFor(async () => expect(await b.db.members.count()).toBe(1));
  });

  it('bỏ qua bản ghi hỏng trên máy chủ', async () => {
    const server = new FakeServer();
    await server.push({ table: 'members', id: 'bad', updatedAt: 5, data: { id: 'bad' } });
    await server.push({
      table: 'members',
      id: 'm1',
      updatedAt: 5,
      data: { ...member({ updatedAt: 5 }) },
    });
    const a = device(server);
    await a.engine.start('u');
    await vi.waitFor(async () => expect(await a.db.members.count()).toBe(1));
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
