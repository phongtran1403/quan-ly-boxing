import { ChevronRight, Plus } from 'lucide-react';
import { Link } from 'wouter';
import type { Account } from '../../domain/access';
import type { Coach, Draft } from '../../domain/schema';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';

export function CoachesPage() {
  const { coaches } = useAppData();
  const active = coaches.filter((coach) => !coach.archived);
  const archived = coaches.filter((coach) => coach.archived);
  return (
    <Page title="HLV và phân quyền" backTo="/settings">
      <p className="lead">
        Mỗi HLV có sổ hoa hồng riêng và đăng nhập bằng tài khoản riêng. Bấm vào từng người để tạo
        tài khoản và chọn họ được làm gì.
      </p>
      <CoachList coaches={active} />
      <Link href="/settings/coaches/new" className="button add-line">
        <Plus aria-hidden /> Thêm HLV
      </Link>
      {archived.length > 0 && (
        <Section title="Đã nghỉ dạy">
          <CoachList coaches={archived} />
        </Section>
      )}
    </Page>
  );
}

function CoachList({ coaches }: { coaches: readonly Draft<Coach>[] }) {
  const { accounts } = useAppData();
  return (
    <ul className="list">
      {coaches.map((coach) => (
        <li key={coach.id} className="row">
          <Link href={`/settings/coaches/${coach.id}`} className="row-main">
            <span className="member-name">{coach.name}</span>
            <span className="row-detail">
              {describeAccount(accounts.find((account) => account.coachId === coach.id))}
            </span>
          </Link>
          <ChevronRight className="row-arrow" aria-hidden />
        </li>
      ))}
    </ul>
  );
}

function describeAccount(account: Account | undefined): string {
  if (!account) return 'Chưa có tài khoản đăng nhập';
  if (!account.active) return `${account.email} · đang khoá`;
  return account.admin ? `${account.email} · toàn quyền` : account.email;
}
