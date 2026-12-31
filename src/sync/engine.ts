import { liveQuery, type Subscription } from 'dexie';
import type { AppDatabase } from '../data/db';
import type { Access } from '../domain/access';
import { FIRST_COACH_ID } from '../domain/defaults';
import {
  LEDGER_TABLES,
  recordSchemas,
  TABLE_NAMES,
  type AnyRecord,
  type Payroll,
  type TableName,
} from '../domain/schema';
import { RETRY_MS } from './retry';

/**
 * Dữ liệu trên máy chủ chia làm hai loại nhánh: phần dùng chung của phòng tập, và sổ hoa hồng
 * riêng của từng HLV mà chỉ quản trị và chính HLV đó đọc được.
 */
export type Branch = 'shared' | `ledger:${string}`;

export function ledgerOf(coachId: string): Branch {
  return `ledger:${coachId}`;
}

function branchOf(table: TableName, record: AnyRecord): Branch {
  return LEDGER_TABLES.some((name) => name === table)
    ? ledgerOf((record as Payroll).coachId)
    : 'shared';
}

/** Một bản ghi trên máy chủ. `data` là toàn bộ bản ghi, trừ cờ `dirty` chỉ có nghĩa trong máy. */
export interface RemoteRecord {
  table: TableName;
  id: string;
  updatedAt: number;
  data: Record<string, unknown>;
}

/** Máy chủ không cho ghi: thiếu quyền, hoặc tháng đã khoá. */
export class RejectedError extends Error {}

export interface RemoteStore {
  /**
   * Nhận mọi thay đổi của một nhánh có mốc máy chủ sau `since`, rồi tiếp tục nhận theo thời
   * gian thực. `cursor` là mốc máy chủ lớn nhất đã thấy; `live` = đã bắt kịp máy chủ.
   */
  subscribe(
    branch: Branch,
    since: number,
    onBatch: (records: RemoteRecord[], cursor: number, live: boolean) => void,
    onError: (error: unknown) => void,
  ): () => void;
  /** Ghi nếu bản trên máy chủ không mới hơn; ngược lại bỏ qua. Báo `RejectedError` nếu bị cấm. */
  push(branch: Branch, record: RemoteRecord): Promise<void>;
  /** Bản đang có trên máy chủ, null nếu không có hoặc không được đọc. */
  read(branch: Branch, table: TableName, id: string): Promise<RemoteRecord | null>;
}

export type SyncStatus =
  | { state: 'connecting' }
  | { state: 'synced'; at: number }
  | { state: 'pending'; count: number }
  | { state: 'offline'; count: number }
  /** Có thay đổi bị máy chủ từ chối; phần còn lại vẫn đồng bộ bình thường. */
  | { state: 'rejected'; count: number }
  | { state: 'error'; message: string };

interface Channel {
  unsubscribe(): void;
  /** Đã đọc xong máy chủ lần đầu. */
  isLive: boolean;
}

interface PendingRecord {
  table: TableName;
  record: AnyRecord;
  branch: Branch;
}

/** Đọc chồng lại một đoạn để không sót bản ghi được ghi gần như đồng thời. Đọc trùng là vô hại. */
const CURSOR_OVERLAP_MS = 5 * 60_000;
const PUSH_CONCURRENCY = 10;

/**
 * Máy chủ khoá số liệu của tháng đã nhận tiền, nên lệnh mở khoá phải tới trước và lệnh khoá
 * phải tới sau mọi thay đổi khác.
 */
function pushOrder({ table, record }: PendingRecord): number {
  if (table !== 'payrolls') return 1;
  return (record as Payroll).paid ? 2 : 0;
}

/**
 * Đồng bộ hai chiều giữa kho trong máy và máy chủ.
 * Quy tắc xung đột: với từng bản ghi, lần sửa sau cùng thắng (so `updatedAt`).
 */
export class SyncEngine {
  private readonly channels = new Map<Branch, Channel>();
  private readonly subscriptions: Subscription[] = [];
  /** Bản ghi bị từ chối và phiên bản đã thử, để không gửi đi gửi lại cùng một thứ. */
  private readonly rejected = new Map<string, number>();
  private branches: readonly Branch[] = [];
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private applying: Promise<void> = Promise.resolve();
  private pushing = false;
  private pushAgain = false;
  private stopped = false;

  constructor(
    private readonly db: AppDatabase,
    private readonly remote: RemoteStore,
    private readonly access: Pick<Access, 'isAdmin' | 'coachId'>,
    private readonly onStatus: (status: SyncStatus) => void,
    private readonly describeError: (error: unknown) => string = String,
    private readonly isOnline: () => boolean = () => navigator.onLine !== false,
  ) {}

  start(): void {
    this.onStatus({ state: 'connecting' });
    const { isAdmin, coachId } = this.access;
    if (isAdmin)
      // Quản trị theo dõi sổ của mọi HLV, kể cả người vừa được thêm từ máy khác.
      this.watch(
        () => this.db.coaches.toCollection().primaryKeys(),
        (ids) => {
          const ledgers = [...new Set([FIRST_COACH_ID, ...ids])].map(ledgerOf);
          void this.listenTo(['shared', ...ledgers]);
        },
      );
    else void this.listenTo(['shared', ledgerOf(coachId ?? '')]);
    this.watch(
      () => this.countDirty(),
      (count) => {
        if (count > 0) void this.push();
      },
    );
    // Mở lúc mất mạng thì báo ngay, không để chữ "Đang kết nối" treo mãi.
    if (!this.isOnline()) void this.push();
  }

  /** Gọi khi có mạng lại hoặc khi mở lại ứng dụng. */
  wake(): void {
    if (this.stopped) return;
    this.rejected.clear();
    void this.listenTo(this.branches);
    void this.push();
  }

  /** Xong nghĩa là không còn đợt ghi nào vào kho trong máy đang chạy dở. */
  stop(): Promise<void> {
    this.stopped = true;
    this.channels.forEach((channel) => channel.unsubscribe());
    this.channels.clear();
    this.subscriptions.forEach((subscription) => subscription.unsubscribe());
    if (this.retryTimer) clearTimeout(this.retryTimer);
    return this.applying;
  }

  /** Số thay đổi chưa tới máy chủ. */
  countDirty(): Promise<number> {
    return this.db.transaction('r', TABLE_NAMES, async () => {
      const counts = await Promise.all(
        TABLE_NAMES.map((name) => this.db.anyRecords(name).where('dirty').equals(1).count()),
      );
      return counts.reduce((sum, count) => sum + count, 0);
    });
  }

  /** Bỏ các thay đổi bị từ chối, lấy lại bản đang có trên máy chủ. */
  async discardRejected(): Promise<void> {
    for (const { table, record, branch } of await this.loadDirty()) {
      if (this.rejected.get(keyOf(table, record.id)) !== record.updatedAt) continue;
      const current = await this.remote.read(branch, table, record.id);
      const parsed = current && this.parse(current);
      if (parsed) await this.db.anyRecords(table).put(parsed);
      else await this.db.anyRecords(table).delete(record.id);
    }
    this.rejected.clear();
    await this.push();
  }

  private watch<T>(query: () => Promise<T>, next: (value: T) => void): void {
    this.subscriptions.push(
      liveQuery(query).subscribe({ next, error: (error: unknown) => this.fail(error) }),
    );
  }

  private async listenTo(branches: readonly Branch[]): Promise<void> {
    this.branches = branches;
    for (const branch of branches) {
      if (this.channels.has(branch)) continue;
      const channel: Channel = { unsubscribe: () => undefined, isLive: false };
      // Giữ chỗ trước khi chờ đọc mốc, để hai lần gọi sát nhau không mở hai kênh.
      this.channels.set(branch, channel);
      const cursor = (await this.db.readMeta(`cursor:${branch}`)) ?? 0;
      if (this.stopped) return;
      channel.unsubscribe = this.remote.subscribe(
        branch,
        Math.max(0, cursor - CURSOR_OVERLAP_MS),
        (records, newCursor, live) => this.receive(branch, records, newCursor, live),
        (error) => {
          // Máy chủ đã đóng kênh nghe; lần thử lại sẽ mở kênh mới.
          this.channels.delete(branch);
          this.fail(error);
        },
      );
    }
  }

  private receive(branch: Branch, records: RemoteRecord[], cursor: number, live: boolean): void {
    // Xếp hàng để hai đợt không chạy chồng nhau.
    this.applying = this.applying
      .then(() => this.applyRemote(branch, records, cursor, live))
      .then(() => {
        const channel = this.channels.get(branch);
        if (!live || !channel) return;
        channel.isLive = true;
        // Tháng có thể vừa được mở khoá, nên thử lại những gì từng bị từ chối.
        if (records.length > 0) this.rejected.clear();
        return this.push();
      })
      .catch((error: unknown) => this.fail(error));
  }

  private parse(remote: RemoteRecord): AnyRecord | null {
    // Bỏ qua dữ liệu hỏng hoặc do phiên bản khác ghi, thay vì để giao diện lỗi.
    const parsed = recordSchemas[remote.table]?.safeParse({ ...remote.data, dirty: 0 });
    return parsed?.success ? parsed.data : null;
  }

  private async applyRemote(
    branch: Branch,
    records: RemoteRecord[],
    cursor: number,
    live: boolean,
  ): Promise<void> {
    if (this.stopped) return;
    await this.db.transaction('rw', [...TABLE_NAMES, 'meta'], async () => {
      for (const remote of records) {
        const incoming = this.parse(remote);
        if (!incoming) continue;
        const table = this.db.anyRecords(remote.table);
        const local = await table.get(incoming.id);
        if (!local || incoming.updatedAt >= local.updatedAt) await table.put(incoming);
      }
      // Máy chủ chưa có gì thì vẫn ghi mốc 0, để biết là đã tải xong.
      const known = (await this.db.readMeta(`cursor:${branch}`)) ?? (live ? -1 : 0);
      if (cursor > known) await this.db.writeMeta(`cursor:${branch}`, cursor);
    });
  }

  private async loadDirty(): Promise<PendingRecord[]> {
    const tables = await Promise.all(
      TABLE_NAMES.map(async (table) =>
        (await this.db.anyRecords(table).where('dirty').equals(1).toArray()).map((record) => ({
          table,
          record,
          branch: branchOf(table, record),
        })),
      ),
    );
    return tables.flat().sort((a, b) => pushOrder(a) - pushOrder(b));
  }

  private isRejected({ table, record }: PendingRecord): boolean {
    return this.rejected.get(keyOf(table, record.id)) === record.updatedAt;
  }

  private async push(): Promise<void> {
    if (this.stopped) return;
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
        await this.pushOnce();
      } while (this.pushAgain && !this.stopped);
      if (!this.stopped) await this.reportDone();
    } catch (error) {
      this.fail(error);
    } finally {
      this.pushing = false;
    }
  }

  private async pushOnce(): Promise<void> {
    // Chờ đọc xong máy chủ lần đầu, để bản cũ trong máy bị thay trước khi kịp đẩy lên.
    const queue = (await this.loadDirty()).filter(
      (item) => this.channels.get(item.branch)?.isLive && !this.isRejected(item),
    );
    let left = queue.length;
    for (const stage of [0, 1, 2]) {
      const items = queue.filter((item) => pushOrder(item) === stage);
      for (let index = 0; index < items.length && !this.stopped; index += PUSH_CONCURRENCY) {
        this.onStatus({ state: 'pending', count: left });
        const group = items.slice(index, index + PUSH_CONCURRENCY);
        await Promise.all(group.map((item) => this.pushRecord(item)));
        left -= group.length;
      }
    }
  }

  private async pushRecord({ table: name, record, branch }: PendingRecord): Promise<void> {
    const { dirty: _localOnly, ...data } = record;
    try {
      await this.remote.push(branch, {
        table: name,
        id: record.id,
        updatedAt: record.updatedAt,
        data,
      });
    } catch (error) {
      if (!(error instanceof RejectedError)) throw error;
      this.rejected.set(keyOf(name, record.id), record.updatedAt);
      return;
    }
    // Chỉ bỏ cờ nếu người dùng không sửa tiếp trong lúc đang đẩy.
    const table = this.db.anyRecords(name);
    await this.db.transaction('rw', table, async () => {
      const latest = await table.get(record.id);
      if (latest?.updatedAt === record.updatedAt) await table.put({ ...latest, dirty: 0 });
    });
  }

  private async reportDone(): Promise<void> {
    if (!this.branches.every((branch) => this.channels.get(branch)?.isLive)) return;
    const refused = (await this.loadDirty()).filter((item) => this.isRejected(item)).length;
    this.onStatus(
      refused > 0 ? { state: 'rejected', count: refused } : { state: 'synced', at: Date.now() },
    );
  }

  private fail(error: unknown): void {
    if (this.stopped) return;
    this.onStatus({ state: 'error', message: this.describeError(error) });
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.wake(), RETRY_MS);
  }
}

function keyOf(table: TableName, id: string): string {
  return `${table}__${id}`;
}
