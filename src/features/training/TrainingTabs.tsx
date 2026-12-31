import { Link } from 'wouter';

const VIEWS = [
  { href: '/training', label: 'Giáo án tuần' },
  { href: '/training/library', label: 'Thư viện bài tập' },
] as const;

export function TrainingTabs({ current }: { current: (typeof VIEWS)[number]['href'] }) {
  return (
    <nav className="segments" aria-label="Giáo án và bài tập">
      {VIEWS.map(({ href, label }) => (
        <Link key={href} href={href} replace aria-current={href === current ? 'page' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function TrainingEmpty({ what }: { what: string }) {
  return (
    <div className="empty">
      <h2>Chưa có {what}</h2>
      <p>Nhập file Excel giáo án đang dùng, hoặc tự thêm bằng nút ở góc trên.</p>
      <Link href="/settings/import" className="button primary">
        Nhập từ Excel
      </Link>
    </div>
  );
}
