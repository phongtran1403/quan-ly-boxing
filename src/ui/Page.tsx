import { ChevronLeft } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useGoBack } from './navigation';

interface PageProps {
  title: string;
  /** Dòng nhỏ dưới tiêu đề. */
  subtitle?: ReactNode;
  /** Có giá trị = trang con, hiện nút quay lại. */
  backTo?: string;
  actions?: ReactNode;
  children: ReactNode;
}

export function Page({ title, subtitle, backTo, actions, children }: PageProps) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <>
      <header className="topbar">
        <div className="topbar-row">
          {backTo !== undefined && <BackButton fallback={backTo} />}
          <div className="topbar-title">
            <h1>{title}</h1>
            {subtitle && <div className="topbar-subtitle">{subtitle}</div>}
          </div>
          {actions}
        </div>
      </header>
      <main className={backTo === undefined ? 'content with-tabs' : 'content'}>{children}</main>
    </>
  );
}

function BackButton({ fallback }: { fallback: string }) {
  const goBack = useGoBack(fallback);
  return (
    <button type="button" className="icon-button on-dark" aria-label="Quay lại" onClick={goBack}>
      <ChevronLeft aria-hidden />
    </button>
  );
}

export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {aside && <div className="section-aside">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
