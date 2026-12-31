import { db, repository } from '../data';
import { adoptAccount, LocalDataError } from '../data/account';
import { mergeLegacyRecords } from '../data/legacy';
import type { Access, Account } from '../domain/access';
import type { Backend, SheetsReport, User } from './backend';
import { SyncEngine, type SyncStatus } from './engine';
import { loadFirebaseConfig, storeFirebaseConfig, type FirebaseConfig } from './firebaseConfig';
import { keepWatching } from './retry';

export type SyncState =
  /** Chưa bật đồng bộ: dữ liệu chỉ nằm trên máy này. */
  | { state: 'off' }
  /** Đang mở kết nối, chưa biết đã đăng nhập hay chưa. */
  | { state: 'opening' }
  | { state: 'signed-out'; notice: string | null }
  /** Đăng nhập được nhưng chưa được cấp quyền, hoặc quản trị đã khoá. */
  | { state: 'no-access'; email: string }
  | { state: 'signed-in'; email: string; status: SyncStatus };

const WRONG_LOGIN = 'Email hoặc mật khẩu không đúng.';

const ERRORS: Record<string, string> = {
  'auth/invalid-credential': WRONG_LOGIN,
  // Dự án Firebase tắt chế độ giấu email thì báo hai mã này thay cho mã ở trên.
  'auth/wrong-password': WRONG_LOGIN,
  'auth/user-not-found': WRONG_LOGIN,
  'auth/invalid-email': 'Email không hợp lệ.',
  'auth/missing-email': 'Hãy nhập email trước.',
  'auth/email-already-in-use': 'Email này đã có tài khoản với mật khẩu khác. Hãy dùng email khác.',
  'auth/weak-password': 'Mật khẩu cần ít nhất 6 ký tự.',
  'auth/too-many-requests': 'Thử sai quá nhiều lần. Đợi vài phút rồi thử lại.',
  'auth/network-request-failed': 'Không có mạng. Kiểm tra kết nối rồi thử lại.',
  'auth/operation-not-allowed': 'Firebase chưa bật cách đăng nhập Email/Password.',
  'auth/admin-restricted-operation':
    'Firebase đang khoá tạo tài khoản mới. Mở ở Authentication, Settings, User actions, bật "Enable create (sign-up)".',
  'auth/configuration-not-found': 'Firebase chưa bật Authentication.',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'Mã kết nối sai: apiKey không hợp lệ.',
  'permission-denied': 'Firebase từ chối truy cập. Kiểm tra lại phần Rules của Firestore.',
  'not-found': 'Firebase chưa tạo Firestore Database.',
  unavailable: 'Không kết nối được máy chủ. Dữ liệu vẫn an toàn trên máy, sẽ tự thử lại.',
};

export function describeSyncError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  return (code && ERRORS[code]) ?? (error instanceof Error ? error.message : String(error));
}

/** Vòng đời đồng bộ: nạp Firebase khi cần, theo dõi đăng nhập và quyền, chạy/dừng bộ máy đồng bộ. */
class SyncSession {
  private current: SyncState = loadFirebaseConfig() ? { state: 'opening' } : { state: 'off' };
  private readonly listeners = new Set<() => void>();
  private backend: Backend | null = null;
  private user: User | null = null;
  private engine: SyncEngine | null = null;
  private engineAccess: Access | null = null;
  private stopWatchingAccounts: () => void = () => undefined;
  private stopWatchingAccess: () => void = () => undefined;
  /** Xếp hàng các lần đổi quyền, vì mỗi lần có thể phải dọn kho trong máy. */
  private adopting: Promise<void> = Promise.resolve();

  constructor() {
    window.addEventListener('online', () => this.engine?.wake());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.engine?.wake();
    });
  }

  getState = (): SyncState => this.current;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private setState(state: SyncState): void {
    this.current = state;
    this.listeners.forEach((listener) => listener());
  }

  /** Mở kết nối nếu máy đã có cấu hình. Firebase chỉ được tải về khi thực sự dùng. */
  async open(): Promise<void> {
    const config = loadFirebaseConfig();
    if (!config || this.backend) return;
    try {
      const { createFirebaseBackend } = await import('./firebaseBackend');
      const backend = createFirebaseBackend(config);
      this.backend = backend;
      backend.onUser((user) => void this.changeUser(backend, user));
    } catch (error) {
      this.setState({ state: 'signed-out', notice: describeSyncError(error) });
    }
  }

  private async changeUser(backend: Backend, user: User | null): Promise<void> {
    await this.close();
    if (this.backend !== backend) return;
    this.user = user;
    if (user) await this.run(backend, user);
    else {
      const notice = this.current.state === 'signed-out' ? this.current.notice : null;
      this.setState({ state: 'signed-out', notice });
    }
  }

  /** Dừng mọi thứ đang chạy cho tài khoản hiện tại, không đụng tới dữ liệu. */
  private async close(): Promise<void> {
    this.user = null;
    this.stopWatchingAccess();
    await this.stopEngine();
  }

  private async stopEngine(): Promise<void> {
    const { engine } = this;
    this.engine = null;
    this.engineAccess = null;
    this.stopWatchingAccounts();
    await engine?.stop();
  }

  private async run(backend: Backend, user: User): Promise<void> {
    this.report(user, { state: 'connecting' });
    // Mở bằng quyền đã biết để dùng được ngay cả khi mất mạng; máy chủ trả lời sau thì cập nhật.
    const known = await db.readMeta('session');
    if (known?.uid === user.uid) this.startEngine(backend, user, known.access);
    this.watchAccess(backend, user);
  }

  private watchAccess(backend: Backend, user: User): void {
    const onError = (error: unknown) => this.reportError(user, error);
    const onAccess = (access: Access | null) => {
      this.adopting = this.adopting.then(() => this.adopt(backend, user, access)).catch(onError);
    };
    this.stopWatchingAccess = keepWatching(
      (onFailure) => backend.watchAccess(user.uid, onAccess, onFailure),
      onError,
    );
  }

  private report(user: User, status: SyncStatus): void {
    if (this.user === user) this.setState({ state: 'signed-in', email: user.email, status });
  }

  private reportError(user: User, error: unknown): void {
    this.report(user, { state: 'error', message: describeSyncError(error) });
  }

  private async adopt(backend: Backend, user: User, access: Access | null): Promise<void> {
    if (this.user !== user) return;
    const isSameScope =
      access &&
      this.engineAccess?.isAdmin === access.isAdmin &&
      this.engineAccess.coachId === access.coachId;
    if (!isSameScope) await this.stopEngine();
    if (!access) {
      await this.forgetGym();
      this.setState({ state: 'no-access', email: user.email });
      return;
    }
    try {
      await adoptAccount(db, user.uid, access);
    } catch (error) {
      if (!(error instanceof LocalDataError)) throw error;
      this.setState({ state: 'signed-out', notice: error.message });
      await backend.signOut();
      return;
    }
    if (!isSameScope && this.user === user) this.startEngine(backend, user, access);
  }

  private startEngine(backend: Backend, user: User, access: Access): void {
    const engine = new SyncEngine(
      db,
      backend.store,
      access,
      (status) => this.report(user, status),
      describeSyncError,
    );
    this.engine = engine;
    this.engineAccess = access;
    engine.start();
    if (!access.isAdmin) return;
    const onError = (error: unknown) => this.reportError(user, error);
    const onAccounts = (accounts: Account[]) => {
      void db.writeMeta('accounts', accounts);
      // Lỗi đang hiện có thể là của chính kênh này; bộ máy đồng bộ kiểm tra rồi báo lại.
      if (this.current.state === 'signed-in' && this.current.status.state === 'error')
        engine.wake();
    };
    this.stopWatchingAccounts = keepWatching(
      (onFailure) => backend.watchAccounts(onAccounts, onFailure),
      onError,
    );
    if (access.coachId === null)
      mergeLegacyRecords(db, () => backend.readLegacyRecords(user.uid)).catch(onError);
  }

  /** Xoá dữ liệu của phòng tập khỏi máy này. Sổ ghi lúc chưa có tài khoản thì không đụng tới. */
  private async forgetGym(): Promise<void> {
    if (await db.readMeta('session')) await repository.wipeLocal();
  }

  async connect(config: FirebaseConfig): Promise<void> {
    await this.disconnect();
    storeFirebaseConfig(config);
    await this.open();
  }

  /** Tắt đồng bộ trên máy này. Dữ liệu trong máy và trên máy chủ đều giữ nguyên. */
  async disconnect(): Promise<void> {
    const { backend } = this;
    this.backend = null;
    await this.close();
    storeFirebaseConfig(null);
    await db.meta.clear();
    await backend?.signOut();
    await backend?.close();
    this.setState({ state: 'off' });
  }

  private connected(): Backend {
    if (!this.backend)
      throw new Error('Chưa kết nối được máy chủ. Kiểm tra mạng rồi mở lại ứng dụng.');
    return this.backend;
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.connected().signIn(email, password);
  }

  async signUp(email: string, password: string): Promise<void> {
    await this.connected().signUp(email, password);
  }

  async sendPasswordReset(email: string): Promise<void> {
    if (!email.trim()) throw new Error('Hãy nhập email trước.');
    await this.connected().sendPasswordReset(email.trim());
  }

  /** Đăng xuất và dọn dữ liệu của phòng tập trên máy này; sổ vẫn còn trên máy chủ. */
  async signOut(): Promise<void> {
    await this.close();
    await this.forgetGym();
    await this.backend?.signOut();
  }

  /** Số thay đổi trên máy này chưa tới máy chủ. */
  async countUnsent(): Promise<number> {
    return (await this.engine?.countDirty()) ?? 0;
  }

  async discardRejected(): Promise<void> {
    await this.engine?.discardRejected();
  }

  /** Tài khoản chỉ nằm trên máy chủ, nên sửa quyền phải có mạng. */
  private online(): Backend {
    if (!navigator.onLine) throw new Error('Việc này cần có mạng. Hãy thử lại khi có kết nối.');
    return this.connected();
  }

  async createAccount(password: string, account: Omit<Account, 'uid'>): Promise<void> {
    const backend = this.online();
    if (account.email.toLowerCase() === this.user?.email.toLowerCase())
      throw new Error('Đây là email của chính bạn. Mỗi HLV cần một email riêng.');
    const others = (await db.readMeta('accounts')) ?? [];
    if (others.some((other) => other.email.toLowerCase() === account.email.toLowerCase()))
      throw new Error('Email này đang là tài khoản của HLV khác.');
    await backend.createAccount(password, account);
  }

  async saveAccount(account: Account): Promise<void> {
    await this.online().saveAccount(account);
  }

  async readSheetsReport(): Promise<SheetsReport | null> {
    return this.online().readSheetsReport();
  }
}

export const syncSession = new SyncSession();
