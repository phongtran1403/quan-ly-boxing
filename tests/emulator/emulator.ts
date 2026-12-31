import { decode, type FirestoreValue } from '../../apps-script/firestore';
import { encodeFields } from '../firestoreRest';

export const PROJECT = 'demo-boxing';
export const AUTH_HOST = '127.0.0.1:9099';
export const FIRESTORE_HOST = '127.0.0.1:8080';
export const DATABASE = `projects/${PROJECT}/databases/(default)`;
/** Người mang mã này bỏ qua mọi quy tắc của máy chủ giả lập, như chủ dự án Firebase thật. */
export const PROJECT_OWNER = { Authorization: 'Bearer owner' };

async function request(url: string, options: RequestInit): Promise<unknown> {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url}: ${response.status} ${await response.text()}`);
  return response.json();
}

/** Về lại một phòng tập chưa có chủ, chưa có tài khoản nào. */
export async function resetServer(): Promise<void> {
  const options = { method: 'DELETE', headers: PROJECT_OWNER };
  await request(`http://${FIRESTORE_HOST}/emulator/v1/${DATABASE}/documents`, options);
  await request(`http://${AUTH_HOST}/emulator/v1/projects/${PROJECT}/accounts`, options);
}

/** Dựng sẵn một tài liệu, bỏ qua các quy tắc. */
export async function seed(path: string, data: object): Promise<void> {
  await request(`http://${FIRESTORE_HOST}/v1/${DATABASE}/documents/${path}`, {
    method: 'PATCH',
    headers: PROJECT_OWNER,
    body: JSON.stringify({ fields: encodeFields(data) }),
  });
}

/** Đọc một tài liệu, bỏ qua các quy tắc. */
export async function read(path: string): Promise<unknown> {
  const url = `http://${FIRESTORE_HOST}/v1/${DATABASE}/documents/${path}`;
  const { fields } = (await request(url, { headers: PROJECT_OWNER })) as {
    fields: Record<string, FirestoreValue>;
  };
  return decode({ mapValue: { fields } });
}

/** Tạo sẵn một tài khoản đăng nhập, trả về mã của nó. */
export async function createLogin(email: string, password: string): Promise<string> {
  const user = await request(
    `http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  return (user as { localId: string }).localId;
}
