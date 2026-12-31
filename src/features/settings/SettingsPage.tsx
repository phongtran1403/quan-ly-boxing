import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';
import { describeSyncState, useSyncState } from '../syncState';
import { InstallGuide } from './InstallGuide';

/** Quản trị thấy mọi mục; HLV chỉ thấy phần tài khoản của mình. */
export function SettingsPage() {
  const { access, coaches, settings } = useAppData();
  const sync = describeSyncState(useSyncState());
  const activeCoaches = coaches.filter((coach) => !coach.archived);
  const { customers, training } = settings.sheets;
  return (
    <Page title="Cài đặt" backTo="/">
      <InstallGuide />
      <ul className="list">
        <MenuLink
          href="/settings/account"
          label="Tài khoản"
          detail={<span className={`sync ${sync.tone}`}>{sync.text}</span>}
        />
        {access.isAdmin && (
          <>
            <MenuLink
              href="/settings/coaches"
              label="HLV và phân quyền"
              detail={activeCoaches.map((coach) => coach.name).join(', ')}
            />
            <MenuLink
              href="/settings/class"
              label="Ca tập và quy định"
              detail={settings.shifts.map((shift) => shift.name).join(', ')}
            />
            <MenuLink
              href="/settings/sheets"
              label="Google Sheets"
              detail={
                customers || training ? 'Tự ghi vào lúc 02:00 mỗi đêm' : 'Chưa chọn file để ghi'
              }
            />
            <MenuLink
              href="/settings/data"
              label="Dữ liệu và sao lưu"
              detail="Nhập, xuất Excel, bản sao lưu"
            />
          </>
        )}
      </ul>
      <p className="version">Sổ Boxing {__APP_VERSION__}</p>
    </Page>
  );
}

function MenuLink({ href, label, detail }: { href: string; label: string; detail?: ReactNode }) {
  return (
    <li className="row">
      <Link href={href} className="row-main">
        <span className="member-name">{label}</span>
        {detail && <span className="row-detail">{detail}</span>}
      </Link>
      <ChevronRight className="row-arrow" aria-hidden />
    </li>
  );
}
