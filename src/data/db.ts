import Dexie, { type EntityTable, type Table } from 'dexie';
import type { AnyRecord, RecordTypes, TableName } from '../domain/schema';

/** Mốc máy chủ đã đọc tới. */
export const SYNC_CURSOR_KEY = 'sync.cursor';

interface MetaEntry {
  key: string;
  value: unknown;
}

/** Kho dữ liệu trong máy (IndexedDB). Giao diện chỉ đọc từ đây nên luôn chạy được khi mất mạng. */
export class AppDatabase extends Dexie {
  declare members: EntityTable<RecordTypes['members'], 'id'>;
  declare packages: EntityTable<RecordTypes['packages'], 'id'>;
  declare revenues: EntityTable<RecordTypes['revenues'], 'id'>;
  declare payrolls: EntityTable<RecordTypes['payrolls'], 'id'>;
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
      .upgrade((transaction) => transaction.table('meta').delete(SYNC_CURSOR_KEY));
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
