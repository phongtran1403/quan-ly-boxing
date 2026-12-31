import { describe, expect, it } from 'vitest';
import { accessOf, canDecide, DEFAULT_PERMISSIONS, OWNER_ACCESS } from '../../src/domain/access';
import {
  emptyPayroll,
  firstOpenMonth,
  monthLedger,
  monthsOf,
  suggestedRate,
  summarizeMonth,
} from '../../src/domain/commission';
import {
  addMonths,
  ageOn,
  daysBetween,
  daysInMonth,
  daysUntilBirthday,
  shiftMonth,
  weekdayOf,
} from '../../src/domain/dates';
import {
  canExtend,
  extensionBatches,
  isExtendedByDefault,
  withExtension,
  withoutExtension,
} from '../../src/domain/extension';
import {
  buildMemberView,
  buildRoster,
  countingStart,
  describeRemaining,
  needsRenewal,
  reminderMessage,
  renewalEnd,
} from '../../src/domain/membership';
import { parseMoney } from '../../src/domain/money';
import { formatSchedule, parseSchedule, shiftFor } from '../../src/domain/schedule';
import { DEFAULT_SETTINGS, FIRST_COACH_ID } from '../../src/domain/defaults';
import { hasMarks, nameKey, normalizePhone, searchable } from '../../src/domain/text';
import { adjustment, attended, member, pack, revenue } from '../builders';

const TODAY = '2026-12-30';

describe('ngày tháng', () => {
  it('cộng tháng không tràn sang tháng sau', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(daysInMonth('2028-02')).toBe(29);
  });

  it('tính khoảng cách ngày và thứ kiểu Việt Nam', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(weekdayOf('2026-12-30')).toBe(4); // thứ tư
    expect(weekdayOf('2027-01-03')).toBe(8); // chủ nhật
  });

  it('tính sinh nhật kế tiếp và tuổi', () => {
    expect(daysUntilBirthday('2001-12-31', TODAY)).toBe(1);
    expect(daysUntilBirthday('2002-01-02', TODAY)).toBe(3);
    expect(daysUntilBirthday('2000-12-30', TODAY)).toBe(0);
    expect(daysUntilBirthday('2004-02-29', '2027-02-27')).toBe(1);
    expect(ageOn('2001-12-31', TODAY)).toBe(24);
    expect(ageOn('2001-12-30', TODAY)).toBe(25);
  });
});

describe('đọc dữ liệu gõ tay', () => {
  it.each([
    ['T2 4 6 17h30', 'T2 4 6 17h30'],
    ['T2, T4, T6 17h30', 'T2 4 6 17h30'],
    ['T 3 5 7 17h 30', 'T3 5 7 17h30'],
    ['T3 T5 T7 20h15', 'T3 5 7 20h15'],
    ['Full tuần 17h30', 'Cả tuần 17h30'],
    ['T7 17h30', 'T7 17h30'],
    ['T 3 5 7 17h', 'T3 5 7 17h'],
    ['T2, T4, T6 7h CN 19h', 'T2 4 6 7h, CN 19h'],
  ])('lịch tập "%s"', (raw, expected) => {
    const parsed = parseSchedule(raw);
    expect(parsed.note).toBe('');
    expect(formatSchedule(parsed.schedule)).toBe(expected);
  });

  it.each(['3 buổi linh hoạt', 'Chiều 15h', 'T2 4 6'])(
    'giữ nguyên văn khi không hiểu: "%s"',
    (raw) => {
      expect(parseSchedule(raw)).toEqual({ schedule: {}, note: raw });
    },
  );

  it('khớp cùng một người được ghi nhiều kiểu', () => {
    expect(nameKey('Em Mẫu ( Tí )')).toBe(nameKey('Em Mẫu Tí'));
    expect(nameKey('A Thử cao')).toBe(nameKey('Anh Thử Cao'));
    expect(nameKey('Em XY Mẫu')).toBe(nameKey('Em XYMẫu'));
    expect(nameKey('E Mẫu e Thử')).toBe(nameKey('Em Mẫu em Thử'));
    expect(nameKey('Em, Mẫu')).toBe(nameKey('E Mẫu '));
    expect(nameKey('Em Mẫu')).not.toBe(nameKey('Em Thử'));
  });

  it('chuẩn hoá số điện thoại và số tiền', () => {
    expect(normalizePhone('090 0000009')).toBe('0900000009');
    expect(normalizePhone('900000008')).toBe('0900000008');
    expect(normalizePhone('+84 912 345 678')).toBe('0912345678');
    expect(parseMoney('1.200.000 đ')).toBe(1_200_000);
    expect(parseMoney('-3,240,000')).toBe(-3_240_000);
    expect(parseMoney('đ')).toBeNull();
  });

  it('tìm kiếm không phân biệt dấu', () => {
    expect(searchable('  Đặng   Thử ')).toBe('dang thu');
  });
});

it('nhận ra dấu mà bàn phím tiếng Việt tự thêm vào email, mật khẩu', () => {
  for (const text of ['hlv@ẽample.com', 'thầy@example.com', 'hlv@xn--ample-b61b.com', 'bõing'])
    expect(hasMarks(text)).toBe(true);
  for (const text of ['', 'hlv.1+a@example.com', 'Boxing 2027!', 'xn--mat-khau'])
    expect(hasMarks(text)).toBe(false);
});

describe('trạng thái gói tập', () => {
  const view = (patch: Parameters<typeof pack>[0], dates: string[] = []) =>
    buildMemberView(member(), [pack(patch)], dates, TODAY, DEFAULT_SETTINGS);

  it('theo thời hạn: ngày cuối vẫn còn hạn', () => {
    expect(view({ endOn: '2027-01-01' }).status).toBe('expiring');
    expect(view({ endOn: '2027-01-02' }).status).toBe('active');
    expect(view({ endOn: TODAY }).status).toBe('expiring');
    expect(view({ endOn: '2026-12-29' }).status).toBe('expired');
    expect(describeRemaining(view({ endOn: TODAY }))).toBe('Hết hạn hôm nay');
  });

  it('theo số buổi: trừ dần khi điểm danh', () => {
    const bySession = { endOn: null, totalSessions: 12, usedBefore: 8 };
    expect(view(bySession).sessionsLeft).toBe(4);
    expect(view(bySession, ['2026-12-02', '2026-12-04']).status).toBe('expiring');
    expect(view(bySession, ['2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09']).status).toBe(
      'expired',
    );
    // Điểm danh trước ngày đóng tiền thuộc gói cũ.
    expect(view(bySession, ['2026-11-30']).sessionsLeft).toBe(4);
  });

  it('vé tích: ghi lại đúng những ngày đã tích của vé hiện tại', () => {
    const ticket = view({ endOn: null, totalSessions: 12 }, [
      '2026-12-09',
      '2026-11-30',
      '2026-12-02',
    ]);
    expect(ticket.stamps).toEqual(['2026-12-02', '2026-12-09']);
    expect(ticket.sessionsLeft).toBe(10);
  });

  describe('mua vé mới khi vừa tập xong', () => {
    const leftAfterRenewal = (
      old: Parameters<typeof pack>[0],
      dates: string[],
      renewal: Parameters<typeof pack>[0] = {},
    ) => {
      const before = view({ endOn: null, totalSessions: 12, ...old }, dates);
      const next = pack({ paidOn: TODAY, endOn: null, totalSessions: 12, ...renewal });
      const start = countingStart(before);
      return buildMemberView(
        member(),
        [{ ...next, ...(start && { countFrom: start }) }],
        dates,
        TODAY,
        DEFAULT_SETTINGS,
      ).sessionsLeft;
    };

    it('buổi gói cũ còn gánh được thì vé mới không trừ thêm', () => {
      expect(leftAfterRenewal({ usedBefore: 11 }, [TODAY])).toBe(12);
      expect(leftAfterRenewal({ totalSessions: null, endOn: TODAY }, [TODAY])).toBe(12);
      // Ghi sổ muộn: khách đóng tiền hôm 28, hôm nay mới nhập.
      const dates = ['2026-12-28', TODAY];
      expect(leftAfterRenewal({ usedBefore: 8 }, dates, { paidOn: '2026-12-28' })).toBe(12);
      expect(leftAfterRenewal({ usedBefore: 11 }, dates, { paidOn: '2026-12-28' })).toBe(11);
    });

    it('gói cũ hết buổi hoặc hết hạn rồi thì buổi hôm nay tính vào vé mới', () => {
      expect(leftAfterRenewal({ usedBefore: 12 }, [TODAY])).toBe(11);
      expect(leftAfterRenewal({ endOn: '2026-12-29' }, [TODAY])).toBe(11);
    });
  });

  it('lấy lần đóng tiền mới nhất làm gói hiện tại', () => {
    const packages = [
      pack({ id: 'old', paidOn: '2026-10-01', endOn: '2026-11-01' }),
      pack({ id: 'new', paidOn: '2026-12-20', endOn: '2027-01-20' }),
    ];
    const result = buildMemberView(member(), packages, [], TODAY, DEFAULT_SETTINGS);
    expect(result.current?.id).toBe('new');
    expect(result.status).toBe('active');
  });

  it('người đã nghỉ không bị nhắc đóng tiền', () => {
    const archived = buildMemberView(
      member({ archived: true }),
      [pack({ endOn: '2026-06-01' })],
      [],
      TODAY,
      DEFAULT_SETTINGS,
    );
    expect(archived.status).toBe('archived');
    expect(needsRenewal([archived, view({ endOn: '2026-12-29' })])).toHaveLength(1);
  });

  it('gia hạn nối tiếp hạn cũ, hoặc tính từ hôm nay khi đã hết', () => {
    expect(renewalEnd(TODAY, 1, '2027-01-08')).toBe('2027-02-08');
    expect(renewalEnd(TODAY, 1, '2026-12-14')).toBe('2027-01-30');
    expect(renewalEnd(TODAY, 3, null)).toBe('2027-03-30');
  });

  it('soạn tin nhắc đúng tình trạng', () => {
    expect(reminderMessage(view({ endOn: '2026-12-14' }))).toContain('đã hết hạn từ ngày 14/12');
    expect(reminderMessage(view({ endOn: '2027-01-01' }))).toContain('sẽ hết hạn ngày 01/01');
    expect(reminderMessage(view({ endOn: null, totalSessions: 10, usedBefore: 9 }))).toContain(
      'còn 1 buổi',
    );
  });
});

describe('lịch ca và điểm danh', () => {
  const { shifts } = DEFAULT_SETTINGS;

  it('xếp giờ lệch ít vào đúng ca', () => {
    expect(shiftFor('17:00', shifts)?.name).toBe('Ca lỡ');
    expect(shiftFor('17:31', shifts)?.name).toBe('Ca lỡ');
    expect(shiftFor('19:30', shifts)?.name).toBe('Ca tối');
    expect(shiftFor('15:00', shifts)).toBeNull();
  });

  it('chia danh sách ngày theo ca và gom người tập ngoài lịch', () => {
    const views = [
      member({ id: 'a', name: 'A', schedule: { '4': '17:30' } }),
      member({ id: 'b', name: 'B', schedule: { '4': '19:00' } }),
      member({ id: 'c', name: 'C', schedule: { '3': '17:30' } }),
      member({ id: 'd', name: 'D', schedule: { '4': '17:30' }, archived: true }),
    ].map((item) => buildMemberView(item, [], [], TODAY, DEFAULT_SETTINGS));
    const roster = buildRoster(views, [attended(TODAY, 'a'), attended(TODAY, 'c')], shifts, TODAY);
    expect(
      roster.map((group) => [group.title, group.entries.map((e) => [e.view.member.id, e.present])]),
    ).toEqual([
      ['Ca lỡ', [['a', true]]],
      ['Ca tối', [['b', false]]],
      ['Tập ngoài lịch', [['c', true]]],
    ]);
  });

  it('người còn vé tích có mặt trong danh sách cả ngày không có lịch', () => {
    const ticket = { endOn: null, totalSessions: 3 };
    const views = [
      buildMemberView(
        member({ id: 'v', name: 'V', schedule: { '3': '17:30' } }),
        [pack(ticket)],
        [],
        TODAY,
        DEFAULT_SETTINGS,
      ),
      buildMemberView(
        member({ id: 'h', name: 'H' }),
        [pack({ ...ticket, usedBefore: 3 })],
        [],
        TODAY,
        DEFAULT_SETTINGS,
      ),
    ];
    expect(
      buildRoster(views, [], shifts, TODAY).map((group) => [
        group.title,
        group.entries.map((entry) => entry.view.member.id),
      ]),
    ).toEqual([['Vé tích', ['v']]]);
    expect(buildRoster(views, [], shifts, '2026-12-29')[0]?.title).toBe('Ca lỡ');
  });
});

describe('cộng ngày hàng loạt', () => {
  const holiday = { id: 'le', on: TODAY, days: 4, reason: 'Nghỉ lễ' };
  const view = (patch: Parameters<typeof pack>[0], archived = false) =>
    buildMemberView(member({ archived }), [pack(patch)], [], TODAY, DEFAULT_SETTINGS);

  it('dời ngày kết thúc, nhớ lượt đã cộng và hoàn tác được', () => {
    const original = pack({ endOn: '2026-12-30' });
    const extended = withExtension(original, holiday);
    expect(extended.endOn).toBe('2027-01-03');
    expect(withExtension(extended, holiday)).toBe(extended);
    expect(withoutExtension(extended, 'le')).toEqual(original);
    expect(withoutExtension(original, 'le')).toBe(original);
  });

  it('gói không có hạn thì không cộng được', () => {
    const ticket = pack({ endOn: null, totalSessions: 12 });
    expect(withExtension(ticket, holiday)).toBe(ticket);
    expect(canExtend(view({ endOn: null, totalSessions: 12 }))).toBe(false);
  });

  it('chọn sẵn người còn hạn, người đã nghỉ thì không có trong danh sách', () => {
    expect(isExtendedByDefault(view({ endOn: '2027-01-05' }))).toBe(true);
    expect(isExtendedByDefault(view({ endOn: '2026-12-29' }))).toBe(false);
    expect(canExtend(view({ endOn: '2026-12-29' }))).toBe(true);
    expect(canExtend(view({ endOn: '2027-01-05' }, true))).toBe(false);
  });

  it('gom từng lượt đã cộng, mới nhất trước', () => {
    const batches = extensionBatches([
      pack({ id: 'a', extensions: [{ ...holiday, id: 'cu', on: '2026-09-02' }, holiday] }),
      pack({ id: 'b', extensions: [holiday] }),
    ]);
    expect(batches.map((batch) => [batch.id, batch.packageIds])).toEqual([
      ['le', ['a', 'b']],
      ['cu', ['a']],
    ]);
  });
});

describe('hoa hồng', () => {
  const rows = [
    { amount: 13_000_000, rate: 0.15 },
    { amount: 3_240_000, rate: 0.3 },
    { amount: -3_240_000, rate: 0.3 },
  ];

  it('cộng theo tỉ lệ từng dòng, hoàn tiền là số âm', () => {
    const summary = summarizeMonth(rows, null, []);
    expect(summary.revenue).toBe(13_000_000);
    expect(summary.gross).toBe(1_950_000);
    expect(summary.gymShare).toBe(11_050_000);
    expect(summary.net).toBe(1_950_000);
  });

  it('tính ngày công rồi mới cộng/trừ các khoản đã duyệt', () => {
    const summary = summarizeMonth(
      [{ amount: 10_000_000, rate: 0.3 }],
      { workedDays: 21, totalDays: 30 },
      [
        adjustment({ kind: 'deduction', amount: 1_000_000, status: 'approved' }),
        adjustment({ kind: 'expense', amount: 200_000, status: 'approved' }),
        adjustment({ kind: 'expense', amount: 999_000, status: 'pending' }),
        adjustment({ kind: 'deduction', amount: 999_000, status: 'rejected' }),
      ],
    );
    expect(summary.earned).toBeCloseTo(2_100_000);
    expect(summary.adjustments).toBe(-800_000);
    expect(summary.net).toBeCloseTo(1_300_000);
  });

  it('mỗi HLV một sổ', () => {
    const books = {
      revenues: [
        revenue({ id: 'r1', order: 1 }),
        revenue({ id: 'r2', order: 0 }),
        revenue({ id: 'r3', coachId: 'hlv-2', month: '2026-11', rate: 0.2 }),
      ],
      payrolls: [],
      adjustments: [adjustment({ month: '2026-10' })],
    };
    expect(monthLedger(books, '2026-12', FIRST_COACH_ID).rows.map((row) => row.id)).toEqual([
      'r2',
      'r1',
    ]);
    expect(monthLedger(books, '2026-12', 'hlv-2').summary.net).toBe(0);
    expect(monthsOf(books, FIRST_COACH_ID)).toEqual(['2026-12', '2026-10']);
    expect(suggestedRate(books.revenues, 'hlv-2', 0.3)).toBe(0.2);
    expect(suggestedRate(books.revenues, 'hlv-9', 0.3)).toBe(0.3);
  });

  it('khoản mới của tháng đã khoá dồn sang tháng gần nhất chưa khoá', () => {
    const paid = (month: string) => ({ ...emptyPayroll(month, FIRST_COACH_ID), paid: true });
    const payrolls = [paid('2026-12'), paid('2027-01')];
    expect(firstOpenMonth(payrolls, '2026-12', FIRST_COACH_ID)).toBe('2027-02');
    expect(firstOpenMonth(payrolls, '2026-11', FIRST_COACH_ID)).toBe('2026-11');
    expect(firstOpenMonth(payrolls, '2026-12', 'hlv-2')).toBe('2026-12');
  });
});

describe('ai được duyệt', () => {
  const coachAccess = accessOf({
    email: 'hlv@example.com',
    coachId: 'hlv-2',
    active: true,
    admin: false,
    rate: 0.3,
    permissions: DEFAULT_PERMISSIONS,
  });
  const hasAccount = (coachId: string) => coachId === 'hlv-2';

  it('khoản chi: quản trị duyệt, HLV không tự duyệt được', () => {
    const expense = { kind: 'expense', coachId: 'hlv-2' } as const;
    expect(canDecide(OWNER_ACCESS, expense, hasAccount)).toBe(true);
    expect(canDecide(coachAccess, expense, hasAccount)).toBe(false);
  });

  it('khoản trừ: chính HLV duyệt, quản trị chỉ thay khi HLV chưa có tài khoản', () => {
    const deduction = { kind: 'deduction', coachId: 'hlv-2' } as const;
    expect(canDecide(coachAccess, deduction, hasAccount)).toBe(true);
    expect(canDecide(OWNER_ACCESS, deduction, hasAccount)).toBe(false);
    expect(canDecide(OWNER_ACCESS, { ...deduction, coachId: 'hlv-3' }, hasAccount)).toBe(true);
    expect(canDecide(coachAccess, { ...deduction, coachId: 'hlv-3' }, hasAccount)).toBe(false);
  });
});
