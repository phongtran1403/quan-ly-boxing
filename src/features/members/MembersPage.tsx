import { CalendarPlus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'wouter';
import { needsRenewal, type MemberView } from '../../domain/membership';
import { normalizePhone, searchable } from '../../domain/text';
import { Chips } from '../../ui/fields';
import { MemberRow, StatusText, WeekStrip } from '../../ui/member';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';

type Filter = 'current' | 'renewal' | 'archived';

function matches(view: MemberView, query: string): boolean {
  const digits = query.replace(/\D/g, '');
  return (
    searchable(view.member.name).includes(searchable(query)) ||
    (digits.length >= 3 && view.member.phone.includes(normalizePhone(digits)))
  );
}

export function MembersPage() {
  const { views, allows } = useAppData();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('current');

  const groups: Record<Filter, MemberView[]> = {
    current: views.filter((view) => !view.member.archived),
    renewal: needsRenewal(views),
    archived: views.filter((view) => view.member.archived),
  };
  // Đang tìm thì tìm trong tất cả, không giới hạn theo bộ lọc.
  const shown = query.trim() ? views.filter((view) => matches(view, query)) : groups[filter];

  return (
    <Page
      title="Học viên"
      actions={
        allows('members') && (
          <Link href="/members/new" className="button on-dark">
            <Plus aria-hidden /> Thêm
          </Link>
        )
      }
    >
      <input
        type="search"
        className="search"
        aria-label="Tìm học viên"
        placeholder="Tìm tên hoặc số điện thoại"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {!query.trim() && (
        <>
          <Chips<Filter>
            even
            label="Lọc học viên"
            options={[
              { value: 'current', label: `Đang tập ${groups.current.length}` },
              { value: 'renewal', label: `Cần đóng ${groups.renewal.length}` },
              { value: 'archived', label: `Đã nghỉ ${groups.archived.length}` },
            ]}
            selected={[filter]}
            onSelect={setFilter}
          />
          {filter === 'current' && allows('extend') && (
            <Link href="/members/extend" className="button">
              <CalendarPlus aria-hidden /> Cộng ngày hàng loạt
            </Link>
          )}
        </>
      )}
      {shown.length === 0 ? (
        <p className="empty-line">
          {query.trim() ? `Không tìm thấy "${query.trim()}".` : 'Chưa có ai trong nhóm này.'}
        </p>
      ) : (
        <ul className="list">
          {shown.map((view) => (
            <MemberRow
              key={view.member.id}
              view={view}
              detail={
                <>
                  <WeekStrip schedule={view.member.schedule} note={view.member.scheduleNote} />
                  <StatusText view={view} />
                </>
              }
            />
          ))}
        </ul>
      )}
    </Page>
  );
}
