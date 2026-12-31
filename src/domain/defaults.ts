import type { Coach, Draft, Settings } from './schema';

/** HLV đầu tiên. Hoa hồng ghi từ trước khi có nhiều HLV đều thuộc về người này. */
export const FIRST_COACH_ID = 'hlv-1';
export const FIRST_COACH: Draft<Coach> = {
  id: FIRST_COACH_ID,
  name: 'HLV chính',
  archived: false,
  order: 0,
};

/** Thứ → nội dung tập. */
export const DEFAULT_WEEK_FOCUS = {
  '2': 'Sức mạnh',
  '3': 'Tốc độ',
  '4': 'Kỹ thuật',
  '5': 'Sức mạnh',
  '6': 'Tốc độ',
  '7': 'Kỹ thuật',
};
/** Chưa chọn file Google Sheets nào. */
export const NO_SHEETS = { customers: '', training: '' };

export const SETTINGS_ID = 'settings';
export const DEFAULT_SETTINGS: Draft<Settings> = {
  id: SETTINGS_ID,
  defaultRate: 0.3,
  warnDays: 2,
  warnSessions: 2,
  shifts: [
    { id: 'ca-lo', name: 'Ca lỡ', start: '17:30', end: '18:45' },
    { id: 'ca-toi', name: 'Ca tối', start: '19:00', end: '20:15' },
  ],
  weekFocus: DEFAULT_WEEK_FOCUS,
  sheets: NO_SHEETS,
};
