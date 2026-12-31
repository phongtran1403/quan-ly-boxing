import { liveQuery, type Subscription } from 'dexie';
import { SYNC_CURSOR_KEY, type AppDatabase } from '../data/db';
import { recordSchemas, TABLE_NAMES, type AnyRecord, type TableName } from '../domain/schema';

/** Một bản ghi trên máy chủ. `data` là toàn bộ bản ghi, trừ cờ `dirty` chỉ có nghĩa trong máy. */
export interface RemoteRecord {
  table: TableName;
  id: string;
  updatedAt: number;
  data: Record<string, unknown>;
}

export interface RemoteStore {
  /**
   * Nhận mọi thay đổi có mốc máy chủ sau `since`, rồi tiếp tục nhận theo thời gian thực.
   * `cursor` là mốc máy chủ lớn nhất đã thấy; `live` = đã bắt kịp máy chủ.
   */
  subscribe(
    since: number,
    onBatch: (records: RemoteRecord[], cursor: number, live: boolean) => void,
    onError: (error: unknown) => void,
  ): () => void;
  /** Ghi nếu bản trên máy chủ không mới hơn; ngược lại bỏ qua. */
  push(record: RemoteRecord): Promise<void>;
}

export type SyncStatus =
  | { state: 'connecting' }
  | { state: 'synced'; at: number }
  | { state: 'pending'; count: number }
  | { state: 'offline'; count: number }
  | { state: 'error'; message: string };

const ACCOUNT_KEY = 'sync.account';
/** Đọc chồng lại một đoạn để không sót bản ghi được ghi gần như đồng thời. Đọc trùng là vô hại. */
const CURSOR_OVERLAP_MS = 5 * 60_000;
const PUSH_CONCURRENCY = 10;
const RETRY_MS = 30_000;

/**
 * Đồng bộ hai chiều giữa kho trong máy và máy chủ.
 * Quy tắc xung đột: với từng bản ghi, lần sửa sau cùng thắng (so `updatedAt`).
 */
export class SyncEngine {
  private unsubscribeRemote: (() => void) | null = null;
  private dirtySubscription: Subscription | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private applying: Promise<void> = Promise.resolve();
  private pulledOnce = false;
  private pushing = false;
  private pushAgain = false;
  private stopped = false;

  constructor(
    private readonly db: AppDatabase,
    private readonly remote: RemoteStore,
    private readonly onStatus: (status: SyncStatus) => void,
    private readonly describeError: (error: unknown) => string = String,
    private readonly isOnline: () => boolean = () => navigator.onLine !== false,
  ) {}

  async start(account: string): Promise<void> {
    this.onStatus({ state: 'connecting' });
    await this.prepareAccount(account);
    if (this.stopped) return;

    await this.subscribeRemote();
    this.dirtySubscription = liveQuery(() => this.countDirty()).subscribe({
      next: (count) => {
        if (count > 0) void this.pushDirty();
      },
      error: (error) => this.fail(error),
    });
  }

  /** Gọi khi có mạng lại hoặc khi mở lại ứng dụng. */
  wake(): void {
    if (this.stopped) return;
    if (this.unsubscribeRemote) void this.pushDirty();
    else void this.subscribeRemote();
  }

  stop(): void {
    this.stopped = true;
    this.unsubscribeRemote?.();
    this.dirtySubscription?.unsubscribe();
    if (this.retryTimer) clearTimeout(this.retryTimer);
  }

  private async subscribeRemote(): Promise<void> {
    const cursor = Number((await this.db.meta.get(SYNC_CURSOR_KEY))?.value ?? 0);
    if (this.stopped || this.unsubscribeRemote) return;
    this.unsubscribeRemote = this.remote.subscribe(
      Math.max(0, cursor - CURSOR_OVERLAP_MS),
      (records, newCursor, live) => {
        // Xếp hàng để hai đợt không chạy chồng nhau.
        this.applying = this.applying
          .then(() => this.applyRemote(records, newCursor))
          .then(() => {
            if (!live) return;
            this.pulledOnce = true;
            return this.pushDirty();
          })
          .catch((error: unknown) => this.fail(error));
      },
      (error) => {
        // Máy chủ đã đóng kênh nghe; lần thử lại sẽ mở kênh mới.
        this.unsubscribeRemote = null;
        this.pulledOnce = false;
        this.fail(error);
      },
    );
  }

  /** Đổi tài khoản: đẩy lại toàn bộ dữ liệu trong máy và đọc lại máy chủ từ đầu. */
  private async prepareAccount(account: string): Promise<void> {
    await this.db.transaction('rw', [...TABLE_NAMES, 'meta'], async () => {
      if ((await this.db.meta.get(ACCOUNT_KEY))?.value === account) return;
      for (const name of TABLE_NAMES)
        await this.db.anyRecords(name).toCollection().modify({ dirty: 1 });
      await this.db.meta.delete(SYNC_CURSOR_KEY);
      await this.db.meta.put({ key: ACCOUNT_KEY, value: account });
    });
  }

  private async countDirty(): Promise<number> {
    const counts = await Promise.all(
      TABLE_NAMES.map((name) => this.db.anyRecords(name).where('dirty').equals(1).count()),
    );
    return counts.reduce((sum, count) => sum + count, 0);
  }

  private async applyRemote(records: RemoteRecord[], cursor: number): Promise<void> {
    if (this.stopped) return;
    await this.db.transaction('rw', [...TABLE_NAMES, 'meta'], async () => {
      for (const remote of records) {
        // Bỏ qua dữ liệu hỏng hoặc do phiên bản khác ghi, thay vì để giao diện lỗi.
        const parsed = recordSchemas[remote.table]?.safeParse({ ...remote.data, dirty: 0 });
        if (!parsed?.success) continue;
        const incoming: AnyRecord = parsed.data;
        const table = this.db.anyRecords(remote.table);
        const local = await table.get(incoming.id);
        if (!local || incoming.updatedAt >= local.updatedAt) await table.put(incoming);
      }
      const known = Number((await this.db.meta.get(SYNC_CURSOR_KEY))?.value ?? 0);
      if (cursor > known) await this.db.meta.put({ key: SYNC_CURSOR_KEY, value: cursor });
    });
  }

  private async pushDirty(): Promise<void> {
    // Chờ đọc xong máy chủ lần đầu, để bản cũ trong máy bị thay trước khi kịp đẩy lên.
    if (!this.pulledOnce || this.stopped) return;
    if (this.pushing) {
      this.pushAgain = true;
      return;
    }
    if (!this.isOnline()) {
      this.onStatus({ state: 'offline', count: await this.countDirty() });
      return;
    }
    this.pushing = true;
    try {
      do {
        this.pushAgain = false;
        for (const name of TABLE_NAMES) await this.pushTable(name);
      } while (this.pushAgain && !this.stopped);
      if (!this.stopped) this.onStatus({ state: 'synced', at: Date.now() });
    } catch (error) {
      this.fail(error);
    } finally {
      this.pushing = false;
    }
  }

  private async pushTable(name: TableName): Promise<void> {
    const table = this.db.anyRecords(name);
    const dirty = await table.where('dirty').equals(1).toArray();
    for (let index = 0; index < dirty.length && !this.stopped; index += PUSH_CONCURRENCY) {
      this.onStatus({ state: 'pending', count: dirty.length - index });
      await Promise.all(
        dirty.slice(index, index + PUSH_CONCURRENCY).map(async (record) => {
          const { dirty: _localOnly, ...data } = record;
          await this.remote.push({ table: name, id: record.id, updatedAt: record.updatedAt, data });
          // Chỉ bỏ cờ nếu người dùng không sửa tiếp trong lúc đang đẩy.
          await this.db.transaction('rw', table, async () => {
            const latest = await table.get(record.id);
            if (latest?.updatedAt === record.updatedAt) await table.put({ ...latest, dirty: 0 });
          });
        }),
      );
    }
  }

  private fail(error: unknown): void {
    if (this.stopped) return;
    this.onStatus({ state: 'error', message: this.describeError(error) });
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.wake(), RETRY_MS);
  }
}
