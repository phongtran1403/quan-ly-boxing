import type { RecordTypes, TableName } from '../src/domain/schema';

/** Giá trị theo cách ghi của Firestore REST. */
export type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  /** Số nguyên được gửi dưới dạng chữ. */
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

type Fields = Record<string, FirestoreValue>;

interface QueryRow {
  document?: { name: string; fields?: Fields };
}

/** Gọi Firestore REST; `path` tính từ gốc cơ sở dữ liệu, ví dụ "documents:runQuery". */
export type Call = (method: 'post' | 'patch', path: string, body: object) => unknown;

export function decode(value: FirestoreValue): unknown {
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(decode);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields ?? {});
  return null;
}

function decodeFields(fields: Fields): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decode(value)]));
}

export class Firestore {
  constructor(
    private readonly projectId: string,
    private readonly call: Call,
  ) {}

  /**
   * Đọc các bản ghi còn dùng của một bảng. Mã tài liệu là "<bảng>__<mã bản ghi>" nên hỏi được
   * theo tiền tố; `since` bỏ qua các mã đứng trước, ví dụ điểm danh từ một ngày.
   */
  readTable<K extends TableName>(table: K, { ledger = '', since = '' } = {}): RecordTypes[K][] {
    const parent = ledger ? `documents/ledgers/${ledger}` : 'documents';
    const root = `projects/${this.projectId}/databases/(default)/${parent}/records`;
    const bound = (op: string, id: string) => ({
      fieldFilter: {
        field: { fieldPath: '__name__' },
        op,
        value: { referenceValue: `${root}/${id}` },
      },
    });
    const rows = this.call('post', `${parent}:runQuery`, {
      structuredQuery: {
        from: [{ collectionId: 'records' }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters: [
              bound('GREATER_THAN_OR_EQUAL', `${table}__${since}`),
              // Dấu ` đứng liền sau dấu _ trong bảng mã, nên mọi mã "<bảng>__…" đều nhỏ hơn mốc này.
              bound('LESS_THAN', `${table}_\``),
            ],
          },
        },
        orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      },
    }) as QueryRow[];
    return rows
      .flatMap(({ document }) => (document ? [decodeFields(document.fields ?? {})] : []))
      .map(({ data }) => data as RecordTypes[K])
      .filter((record) => !record.deleted);
  }

  /** Để lại kết quả cho ứng dụng hiện ở Cài đặt, mục Google Sheets. */
  report(result: { at: string; ok: boolean; message: string }): void {
    this.call('patch', 'documents/gym/sheets', {
      fields: {
        at: { timestampValue: result.at },
        ok: { booleanValue: result.ok },
        message: { stringValue: result.message },
      },
    });
  }
}
