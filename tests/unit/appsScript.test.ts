import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import code from 'virtual:apps-script';
import { decode, Firestore } from '../../apps-script/firestore';
import { toCellValue } from '../../apps-script/sheet';
import { FIRST_COACH_ID } from '../../src/domain/defaults';
import { encode, encodeFields } from '../firestoreRest';
import { attended, member, pack, payroll, revenue, settings } from '../builders';

interface FakeRecord {
  id: string;
}

/** Máy chủ giả: trả các bản ghi có mã nằm trong khoảng được hỏi. */
function answer(stored: Record<string, Record<string, FakeRecord[]>>, path: string, body: string) {
  const branch = /documents(?:\/ledgers\/([^:]+))?:runQuery/.exec(path)?.[1] ?? 'shared';
  const [from = '', to = ''] = [
    ...body.matchAll(/"referenceValue":"[^"]*\/records\/([^"]*)"/g),
  ].map((match) => match[1] ?? '');
  return Object.entries(stored[branch] ?? {})
    .flatMap(([table, records]) =>
      records.map((record) => ({ name: `${table}__${record.id}`, table, record })),
    )
    .filter(({ name }) => name >= from && name < to)
    .map(({ name, table, record }) => ({
      document: { name, fields: encodeFields({ table, id: record.id, data: record }) },
    }));
}

interface FakeSheet {
  rows: unknown[][];
  /** Theo cột. */
  formats: string[];
  widths: number[];
  /** 'dòng:cột' → nội dung. */
  notes: Record<string, string>;
}

/** Bảng tính giả, chỉ nhớ những gì các bài thử cần xem. */
function fakeSpreadsheet() {
  const sheets = new Map<string, FakeSheet>();
  const open = (name: string) => {
    const sheet = sheets.get(name);
    if (!sheet) return null;
    let maxRows = 1000;
    const range = (row: number, column: number) => {
      const chain: Record<string, unknown> = {
        setValues(values: unknown[][]) {
          values.forEach((cells, index) => (sheet.rows[row - 1 + index] = cells));
          return proxy;
        },
        setNumberFormat(format: string) {
          sheet.formats[column - 1] = format;
          return proxy;
        },
        setNote(note: string) {
          sheet.notes[`${row}:${column}`] = note;
          return proxy;
        },
      };
      const proxy: unknown = new Proxy(chain, {
        get: (target, key) => target[String(key)] ?? (() => proxy),
      });
      return proxy;
    };
    return new Proxy(
      {},
      {
        get: (_, key) =>
          ({
            getRange: range,
            getMaxRows: () => maxRows,
            getMaxColumns: () => 26,
            insertRowsAfter: (_after: number, count: number) => (maxRows += count),
            protect: () => range(1, 1),
            setColumnWidth: (column: number, width: number) => (sheet.widths[column - 1] = width),
            clear: () => (sheet.rows = []),
            clearNotes: () => (sheet.notes = {}),
          })[String(key)] ?? (() => undefined),
      },
    );
  };
  return {
    sheets,
    spreadsheet: {
      getSheetByName: open,
      getNumSheets: () => sheets.size,
      insertSheet(name: string) {
        sheets.set(name, { rows: [], formats: [], widths: [], notes: {} });
        return open(name);
      },
    },
  };
}

function runScript(stored: Parameters<typeof answer>[0], functionName: string) {
  const files = new Map<string, ReturnType<typeof fakeSpreadsheet>>();
  const reports: unknown[] = [];
  const triggers = [{ getHandlerFunction: () => 'ghiVaoSheets' }];
  const schedule: unknown[] = [];
  const builder: unknown = new Proxy(
    {},
    {
      get: (_, key) =>
        key === 'create'
          ? () => triggers.push({ getHandlerFunction: () => 'ghiVaoSheets' })
          : (...args: unknown[]) => {
              if (args.length > 0) schedule.push([key, ...args]);
              return builder;
            },
    },
  );
  const context = vm.createContext({
    PROJECT_ID: 'du-an-thu',
    ScriptApp: {
      getOAuthToken: () => 'mã-thử',
      getProjectTriggers: () => [...triggers],
      deleteTrigger: vi.fn((trigger) => triggers.splice(triggers.indexOf(trigger), 1)),
      newTrigger: () => builder,
    },
    Utilities: {
      formatDate: (_: Date, zone: string, format: string) => {
        expect(zone).toBe('Asia/Ho_Chi_Minh');
        return format === 'yyyy-MM-dd' ? '2026-12-31' : '02:00 31/12/2026';
      },
    },
    UrlFetchApp: {
      fetch(url: string, options: { method: string; payload: string }) {
        const isReport = options.method === 'patch';
        if (isReport) reports.push(JSON.parse(options.payload));
        const body = isReport ? {} : answer(stored, url, options.payload);
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify(body),
        };
      },
    },
    SpreadsheetApp: {
      openById(id: string) {
        const file = files.get(id) ?? fakeSpreadsheet();
        files.set(id, file);
        return file.spreadsheet;
      },
    },
  });
  const run = () => vm.runInContext(`${code}\n${functionName}();`, context);
  return { run, files, reports, triggers, schedule };
}

const SHARED = {
  settings: [settings({ sheets: { customers: 'file-khach', training: 'file-bai' } })],
  members: [
    member({ id: 'a', name: 'Anh Mẫu', phone: '0900000001' }),
    member({ id: 'b', name: '=Em Lạ', archived: true }),
    member({ id: 'c', name: 'Em Đã Xoá', deleted: 1 }),
  ],
  packages: [pack({ id: 'pa', memberId: 'a', totalSessions: 12 })],
  attendance: [attended('2026-12-02', 'a'), attended('2024-01-01', 'a')],
};

describe('ghi vào Google Sheets', () => {
  it('đọc đúng mọi kiểu giá trị của Firestore', () => {
    const value = { a: 1, b: 0.3, c: 'chữ', d: null, e: [true, { f: 'x' }], g: [] };
    expect(decode(encode(value))).toEqual(value);
  });

  it('chỉ hỏi máy chủ đúng bảng và đúng khoảng cần đọc', () => {
    const call = vi.fn(() => []);
    new Firestore('p', call).readTable('attendance', { since: '2026-01-01' });
    expect(JSON.stringify(call.mock.calls[0])).toContain('/records/attendance__2026-01-01');
    new Firestore('p', call).readTable('revenues', { ledger: 'hlv-1' });
    expect(call.mock.lastCall?.at(1)).toBe('documents/ledgers/hlv-1:runQuery');
  });

  it('giữ nguyên chữ dễ bị hiểu nhầm là công thức, đổi ngày thành số của bảng tính', () => {
    const text = { title: '', format: 'text', width: 1 } as const;
    expect(toCellValue('=1+1', text)).toBe("'=1+1");
    expect(toCellValue('0900000001', text)).toBe('0900000001');
    expect(toCellValue('2026-12-30', { ...text, format: 'date' })).toBe(46386);
    expect(toCellValue(null, text)).toBe('');
  });
});

describe(
  'GS-05 Ghi sang hai file Google Sheets có sẵn',
  { meta: { given: 'File khách hàng đang có tab của người dùng; sổ có học viên và doanh thu' } },
  () => {
    it('Ghi lần đầu → mỗi bảng một tab tên "App - …", tab có sẵn giữ nguyên', () => {
      const script = runScript(
        { shared: SHARED, [FIRST_COACH_ID]: { revenues: [revenue()] } },
        'ghiVaoSheets',
      );
      const file = fakeSpreadsheet();
      file.spreadsheet.insertSheet('Trang tính1');
      file.sheets.get('Trang tính1')?.rows.push(['Ghi chú riêng']);
      script.files.set('file-khach', file);
      script.run();

      expect([...file.sheets.keys()]).toEqual([
        'Trang tính1',
        'App - Danh sách học viên',
        'App - Doanh thu từng tháng',
        'App - Tổng kết hoa hồng',
        'App - Chi và khoản trừ',
        'App - Điểm danh',
      ]);
      expect(file.sheets.get('Trang tính1')?.rows).toEqual([['Ghi chú riêng']]);
      const members = file.sheets.get('App - Danh sách học viên');
      expect(members?.rows.map((row) => row[1])).toEqual(['Tên khách hàng', 'Anh Mẫu', "'=Em Lạ"]);
      expect(members?.formats[2]).toBe('@');
      // Một buổi trong ứng dụng; lượt điểm danh từ năm 2024 nằm ngoài khoảng đọc.
      expect(members?.rows[1]?.slice(10, 12)).toEqual([1, 11]);
      expect(file.sheets.get('App - Điểm danh')?.rows).toHaveLength(2);
      expect([...(script.files.get('file-bai')?.sheets.keys() ?? [])]).toEqual([
        'App - Giáo án',
        'App - Thư viện bài tập',
      ]);
      expect(script.reports).toMatchObject([{ fields: { ok: { booleanValue: true } } }]);
    });

    it('Ghi lần sau → dòng cũ được thay hết, cột đủ rộng để đọc', () => {
      const script = runScript({ shared: SHARED }, 'ghiVaoSheets');
      script.run();
      const sheet = script.files.get('file-khach')?.sheets.get('App - Danh sách học viên');
      if (!sheet) throw new Error('thiếu tab');
      Object.assign(sheet, { widths: [], notes: { '1:1': 'ghi chú của bản cũ' } });
      sheet.rows.push(['dòng thừa']);
      script.run();

      const [titles = [], ...rows] = sheet.rows as string[][];
      expect(rows).toHaveLength(2);
      titles.forEach((title, index) =>
        expect(sheet.widths[index], title).toBeGreaterThan(title.length * 7),
      );
      // Ghi chú nằm ở cột cuối để không che số liệu.
      expect(Object.keys(sheet.notes)).toEqual([`1:${titles.length}`]);
    });

    it('Chưa chọn file → không ghi gì, lỗi gửi về ứng dụng', () => {
      const script = runScript({ shared: {} }, 'ghiVaoSheets');
      expect(script.run).toThrow('Chưa chọn file');
      expect(script.files.size).toBe(0);
      expect(script.reports).toMatchObject([{ fields: { ok: { booleanValue: false } } }]);
    });

    it('Bật lịch hai lần → vẫn chỉ một lịch, 02:00 giờ Việt Nam mỗi ngày', () => {
      const script = runScript({ shared: SHARED }, 'caiDat');
      script.run();
      script.run();
      expect(script.triggers).toHaveLength(1);
      expect(script.schedule.slice(0, 4)).toEqual([
        ['everyDays', 1],
        ['atHour', 2],
        ['nearMinute', 0],
        ['inTimezone', 'Asia/Ho_Chi_Minh'],
      ]);
    });
  },
);

describe(
  'NT-06 Kết quả nhận tiền lên Google Sheets',
  { meta: { given: 'Tháng 11 HLV đã tích nhận tiền ngày 05/12, tháng 12 chưa tích' } },
  () => {
    it('Ghi sang Google Sheets → tháng 11 có chữ "Đã nhận tiền hoa hồng" và ngày nhận, tháng 12 "Chưa nhận"', () => {
      const script = runScript(
        {
          shared: SHARED,
          [FIRST_COACH_ID]: {
            revenues: [revenue(), revenue({ id: 'r2', month: '2026-11' })],
            payrolls: [payroll({ month: '2026-11', paid: true, paidOn: '2026-12-05' })],
          },
        },
        'ghiVaoSheets',
      );
      script.run();
      const months = script.files.get('file-khach')?.sheets.get('App - Tổng kết hoa hồng');
      expect(months?.rows.slice(1).map((row) => [...row.slice(0, 4), ...row.slice(7)])).toEqual([
        ['Tháng 12/2026', 'HLV chính', 1_200_000, 360_000, 'Chưa nhận', ''],
        ['Tháng 11/2026', 'HLV chính', 1_200_000, 360_000, 'Đã nhận tiền hoa hồng', 46361],
      ]);
    });
  },
);
