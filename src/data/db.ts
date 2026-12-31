import Dexie, { type EntityTable, type Table } from 'dexie';
import { OWNER_ACCESS, type Access, type Account } from '../domain/access';
import { FIRST_COACH } from '../domain/defaults';
import { TABLE_NAMES, type AnyRecord, type RecordTypes, type TableName } from '../domain/schema';
import { upgradeRecord } from './legacy';

/** Mốc máy chủ đã đọc tới và mã tài khoản, theo cách ghi của bản 1.x. */
const LEGACY_CURSOR_KEY = 'sync.cursor';
const LEGACY_ACCOUNT_KEY = 'sync.account';

/**
 * Mốc thời gian nhỏ nhất, cho dữ liệu do máy tự tạo hoặc nhập từ Excel: không bao giờ
 * đè lên chỉnh sửa thật đã làm trên máy khác.
 */
export const LOWEST_TIMESTAMP = 1;

/** Những gì máy này tự ghi nhớ, không đồng bộ sang máy khác. */
export interface MetaValues {
  /** Tài khoản đang dùng và quyền của nó, để mở được ứng dụng khi mất mạng. */
  session: { uid: string; access: Access };
  /** Tài khoản của các HLV. Chỉ máy của quản trị có. */
  accounts: Account[];
  /** Đã gộp dữ liệu mà bản 1.x để trên máy chủ. */
  legacyMerged: boolean;
  /** Mốc máy chủ đã đọc tới, theo từng nhánh dữ liệu. Chưa có mốc là chưa tải xong lần nào. */
  [cursor: `cursor:${string}`]: number;
}

interface MetaEntry {
  key: string;
  value: unknown;
}

/** Kho dữ liệu trong máy (IndexedDB). Giao diện chỉ đọc từ đây nên luôn chạy được khi mất mạng. */
export class AppDatabase extends Dexie {
  declare coaches: EntityTable<RecordTypes['coaches'], 'id'>;
  declare members: EntityTable<RecordTypes['members'], 'id'>;
  declare packages: EntityTable<RecordTypes['packages'], 'id'>;
  declare revenues: EntityTable<RecordTypes['revenues'], 'id'>;
  declare payrolls: EntityTable<RecordTypes['payrolls'], 'id'>;
  declare adjustments: EntityTable<RecordTypes['adjustments'], 'id'>;
  declare attendance: EntityTable<RecordTypes['attendance'], 'id'>;
  declare settings: EntityTable<RecordTypes['settings'], 'id'>;
  declare lessons: EntityTable<RecordTypes['lessons'], 'id'>;
  declare exercises: EntityTable<RecordTypes['exercises'], 'id'>;
  declare meta: EntityTable<MetaEntry, 'key'>;

  constructor(name = 'so-boxing') {
    super(name);
    this.version(1).stores({
      members: 'id, dirty',
      packages: 'id, dirty, memberId',
      revenues: 'id, dirty, memberId, packageId',
      payrolls: 'id, dirty',
      attendance: 'id, dirty, memberId',
      settings: 'id, dirty',
      meta: 'key',
    });
    // Bản cũ bỏ qua bảng nó chưa biết nhưng vẫn dời mốc đồng bộ, nên phải đọc lại máy chủ từ đầu.
    this.version(2)
      .stores({ lessons: 'id, dirty', exercises: 'id, dirty' })
      .upgrade((transaction) => transaction.table('meta').delete(LEGACY_CURSOR_KEY));
    // 2.0: hoa hồng gắn với từng HLV, dữ liệu trên máy chủ chuyển sang nhánh chung của phòng tập.
    this.version(3)
      .stores({ coaches: 'id, dirty', adjustments: 'id, dirty' })
      .upgrade(async (transaction) => {
        const payrolls = transaction.table<AnyRecord>('payrolls');
        const old = await payrolls.toArray();
        await payrolls.clear();
        for (const item of old)
          for (const { table, record } of upgradeRecord('payrolls', { ...item }))
            await transaction.table(table).put(record);
        const revenues = transaction.table('revenues');
        await revenues.toCollection().modify({ coachId: FIRST_COACH.id });
        await transaction.table('packages').toCollection().modify({ extensions: [] });
        if (old.length > 0 || (await revenues.count()) > 0)
          await transaction
            .table('coaches')
            .put({ ...FIRST_COACH, updatedAt: LOWEST_TIMESTAMP, deleted: 0, dirty: 1 });
        // Chỗ mới trên máy chủ còn trống, nên gửi lại toàn bộ.
        for (const table of TABLE_NAMES)
          await transaction.table(table).toCollection().modify({ dirty: 1 });
        const meta = transaction.table<MetaEntry>('meta');
        const uid = (await meta.get(LEGACY_ACCOUNT_KEY))?.value;
        // Tài khoản của bản 1.x luôn là chủ phòng tập.
        if (uid) await meta.put({ key: 'session', value: { uid, access: OWNER_ACCESS } });
        await meta.bulkDelete([LEGACY_ACCOUNT_KEY, LEGACY_CURSOR_KEY]);
      });
  }

  async readMeta<K extends keyof MetaValues>(key: K): Promise<MetaValues[K] | undefined> {
    return (await this.meta.get(key))?.value as MetaValues[K] | undefined;
  }

  async writeMeta<K extends keyof MetaValues>(key: K, value: MetaValues[K]): Promise<void> {
    await this.meta.put({ key, value });
  }

  records<K extends TableName>(name: K): Table<RecordTypes[K], string> {
    return this.table(name);
  }

  /** Bảng nhìn dưới dạng bản ghi chung, dùng cho đồng bộ và sao lưu. */
  anyRecords(name: TableName): Table<AnyRecord, string> {
    return this.table(name);
  }
}

export const db = new AppDatabase();
