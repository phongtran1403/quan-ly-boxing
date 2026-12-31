import type { Access, Account } from '../domain/access';
import type { RemoteStore } from './engine';

export interface User {
  uid: string;
  email: string;
}

/** Bản ghi mà phiên bản 1.x để trên máy chủ. */
export interface LegacyRecord {
  table: string;
  data: Record<string, unknown>;
}

/** Kết quả lần ghi Google Sheets gần nhất, do Apps Script để lại. */
export interface SheetsReport {
  at: Date;
  ok: boolean;
  message: string;
}

type Unsubscribe = () => void;

/** Mọi thứ ứng dụng cần từ máy chủ. Bản thật là Firebase; bản giả dùng khi kiểm thử. */
export interface Backend {
  readonly store: RemoteStore;

  onUser(listener: (user: User | null) => void): void;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;

  /**
   * Theo dõi quyền của tài khoản đang đăng nhập; null = chưa được cấp quyền hoặc đã bị khoá.
   * Phòng tập chưa có chủ thì tài khoản đăng nhập đầu tiên trở thành chủ.
   */
  watchAccess(
    uid: string,
    onAccess: (access: Access | null) => void,
    onError: (error: unknown) => void,
  ): Unsubscribe;
  watchAccounts(
    onAccounts: (accounts: Account[]) => void,
    onError: (error: unknown) => void,
  ): Unsubscribe;
  /** Tạo tài khoản đăng nhập cho người khác mà không làm mất phiên của mình. */
  createAccount(password: string, account: Omit<Account, 'uid'>): Promise<void>;
  saveAccount(account: Account): Promise<void>;

  readSheetsReport(): Promise<SheetsReport | null>;
  readLegacyRecords(uid: string): Promise<LegacyRecord[]>;
  close(): Promise<void>;
}
