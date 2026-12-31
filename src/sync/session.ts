import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import { db } from '../data';
import { SyncEngine, type SyncStatus } from './engine';
import { loadFirebaseConfig, storeFirebaseConfig, type FirebaseConfig } from './firebaseConfig';

export type SyncState =
  /** Chưa bật đồng bộ: dữ liệu chỉ nằm trên máy này. */
  | { state: 'off' }
  | { state: 'signed-out' }
  | { state: 'signed-in'; email: string; status: SyncStatus };

const AUTH_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
  'auth/invalid-email': 'Email không hợp lệ.',
  'auth/email-already-in-use': 'Email này đã có tài khoản. Hãy bấm Đăng nhập.',
  'auth/weak-password': 'Mật khẩu cần ít nhất 6 ký tự.',
  'auth/too-many-requests': 'Thử sai quá nhiều lần. Đợi vài phút rồi thử lại.',
  'auth/network-request-failed': 'Không có mạng. Kiểm tra kết nối rồi thử lại.',
  'auth/operation-not-allowed': 'Firebase chưa bật cách đăng nhập Email/Password.',
  'auth/admin-restricted-operation':
    'Đã khoá tạo tài khoản mới. Hãy bấm Đăng nhập bằng tài khoản đã có.',
  'auth/configuration-not-found': 'Firebase chưa bật Authentication.',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'Mã kết nối sai: apiKey không hợp lệ.',
  'permission-denied': 'Firebase từ chối truy cập. Kiểm tra lại phần Rules của Firestore.',
  'not-found': 'Firebase chưa tạo Firestore Database.',
  unavailable: 'Không kết nối được máy chủ. Dữ liệu vẫn an toàn trên máy, sẽ tự thử lại.',
};

export function describeSyncError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  return (code && AUTH_ERRORS[code]) ?? (error instanceof Error ? error.message : String(error));
}

/** Vòng đời đồng bộ: nạp Firebase khi cần, theo dõi đăng nhập, chạy/dừng bộ máy đồng bộ. */
class SyncSession {
  private current: SyncState = { state: 'off' };
  private readonly listeners = new Set<() => void>();
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private engine: SyncEngine | null = null;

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
    if (!config || this.app) return;
    const [{ initializeApp }, { getAuth, onAuthStateChanged }] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
    ]);
    this.app = initializeApp(config);
    this.auth = getAuth(this.app);
    this.setState({ state: 'signed-out' });
    onAuthStateChanged(this.auth, (user) => {
      this.engine?.stop();
      this.engine = null;
      if (user) void this.run(user.uid, user.email ?? '');
      else if (this.app) this.setState({ state: 'signed-out' });
    });
  }

  private async run(uid: string, email: string): Promise<void> {
    if (!this.app) return;
    this.setState({ state: 'signed-in', email, status: { state: 'connecting' } });
    const [{ getFirestore }, { createFirestoreRemote }] = await Promise.all([
      import('firebase/firestore'),
      import('./firestoreRemote'),
    ]);
    if (this.auth?.currentUser?.uid !== uid) return;
    const engine = new SyncEngine(
      db,
      createFirestoreRemote(getFirestore(this.app), uid),
      (status) => this.setState({ state: 'signed-in', email, status }),
      describeSyncError,
    );
    this.engine = engine;
    await engine.start(uid);
  }

  async connect(config: FirebaseConfig): Promise<void> {
    await this.disconnect();
    storeFirebaseConfig(config);
    await this.open();
  }

  /** Tắt đồng bộ trên máy này. Dữ liệu trong máy và trên máy chủ đều giữ nguyên. */
  async disconnect(): Promise<void> {
    const { app } = this;
    await this.signOut();
    this.app = null;
    this.auth = null;
    storeFirebaseConfig(null);
    if (app) await (await import('firebase/app')).deleteApp(app);
    this.setState({ state: 'off' });
  }

  async signIn(email: string, password: string): Promise<void> {
    const { signInWithEmailAndPassword } = await import('firebase/auth');
    if (this.auth) await signInWithEmailAndPassword(this.auth, email, password);
  }

  async signUp(email: string, password: string): Promise<void> {
    const { createUserWithEmailAndPassword } = await import('firebase/auth');
    if (this.auth) await createUserWithEmailAndPassword(this.auth, email, password);
  }

  async signOut(): Promise<void> {
    this.engine?.stop();
    this.engine = null;
    if (this.auth) await (await import('firebase/auth')).signOut(this.auth);
  }
}

export const syncSession = new SyncSession();
