import { expect, test as base, type Browser, type Page } from '@playwright/test';
import { DEFAULT_PERMISSIONS, type Permissions } from '../../src/domain/access';
import { FIRST_COACH_ID } from '../../src/domain/defaults';
import type { AnyRecord } from '../../src/domain/schema';
import { coach, type Book } from '../builders';
import { NOW } from '../case';
import { createLogin, resetServer, seed } from './emulator';

export const OWNER = 'chu@example.com';
/** Không có cụm chữ nào để bàn phím tiếng Việt tự thêm dấu, vì điện thoại ảo gõ email này. */
export const COACH = 'hlv@phong.invalid';
export const PASSWORD = 'mat-khau-gia';

/** Thầy Thử là HLV có tài khoản trong mọi case; mã này dùng cho khoản thu, chi, trừ của người đó. */
export const COACH_ID = 'hlv-2';
export const mine = { coachId: COACH_ID };

/** Hết mỗi case thì tắt mọi máy, kẻo máy cũ còn đăng nhập sẽ nhận luôn phòng tập của case sau. */
export const test = base.extend<{ devices: undefined }>({
  devices: [
    async ({ browser }, use) => {
      await use(undefined);
      await Promise.all(browser.contexts().map((context) => context.close()));
    },
    { auto: true },
  ],
});

async function store(table: string, record: AnyRecord): Promise<void> {
  const { dirty: _, ...data } = record;
  const root = 'coachId' in record ? `ledgers/${record.coachId}/records` : 'records';
  await seed(`${root}/${table}__${record.id}`, {
    ...{ table, id: record.id, updatedAt: record.updatedAt, data },
    syncedAt: new Date(),
  });
}

/** Dựng phòng tập trên máy chủ: có chủ, HLV chính, Thầy Thử (có tài khoản) và sổ đã cho. */
export async function openGym(
  tables: Book = {},
  permissions: Partial<Permissions> = {},
): Promise<void> {
  await resetServer();
  await seed('gym/main', { owner: await createLogin(OWNER, PASSWORD), createdAt: new Date() });
  await seed(`accounts/${await createLogin(COACH, PASSWORD)}`, {
    ...{ email: COACH, coachId: COACH_ID, active: true, admin: false, rate: 0.3 },
    permissions: { ...DEFAULT_PERMISSIONS, ...permissions },
    updatedAt: new Date(),
  });
  const coaches = [
    coach({ id: FIRST_COACH_ID, name: 'HLV chính', order: 0 }),
    coach({ id: COACH_ID, name: 'Thầy Thử' }),
    ...(tables.coaches ?? []),
  ];
  for (const [table, records] of Object.entries({ ...tables, coaches }))
    for (const record of records) await store(table, record);
}

/** Mở ứng dụng trên một máy mới tinh, chưa đăng nhập. */
export async function openDevice(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.clock.setFixedTime(NOW);
  await page.goto('/');
  return page;
}

export async function fillLogin(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
}

export async function signIn(page: Page, email: string): Promise<void> {
  await fillLogin(page, email);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.locator('body')).toContainText('Hôm nay');
}

export async function signUpAsOwner(page: Page, email: string): Promise<void> {
  await fillLogin(page, email);
  await page.getByText('Chưa có tài khoản?').click();
  await page.getByRole('button', { name: 'Tạo tài khoản chủ phòng tập' }).click();
}

/** Máy của quản trị và máy của Thầy Thử, đều đã đăng nhập vào phòng tập vừa dựng. */
export async function openPhones(
  browser: Browser,
  tables?: Book,
  permissions?: Partial<Permissions>,
): Promise<{ admin: Page; trainer: Page }> {
  await openGym(tables, permissions);
  const [admin, trainer] = [await openDevice(browser), await openDevice(browser)];
  await signIn(admin, OWNER);
  await signIn(trainer, COACH);
  return { admin, trainer };
}

/** Trang phân quyền của Thầy Thử trên máy quản trị. */
export async function openPermissions(admin: Page): Promise<void> {
  await admin.goto(`/#/settings/coaches/${COACH_ID}`);
  await expect(admin.getByRole('button', { name: 'Lưu phân quyền' })).toBeVisible();
}

export async function switchPermission(admin: Page, name: RegExp): Promise<void> {
  await admin.getByRole('switch', { name }).click();
  await admin.getByRole('button', { name: 'Lưu phân quyền' }).click();
  await expect(admin.getByText('Đã lưu phân quyền.')).toBeVisible();
}
