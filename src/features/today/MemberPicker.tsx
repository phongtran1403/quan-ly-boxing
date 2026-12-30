import { useEffect, useRef, useState } from 'react';
import type { MemberView } from '../../domain/membership';
import { searchable } from '../../domain/text';
import { StatusText } from '../../ui/member';

interface MemberPickerProps {
  title: string;
  views: readonly MemberView[];
  onPick(view: MemberView): void;
  onClose(): void;
}

export function MemberPicker({ title, views, onPick, onClose }: MemberPickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  useEffect(() => dialog.current?.showModal(), []);

  const needle = searchable(query);
  const matches = views
    .filter((view) => searchable(view.member.name).includes(needle))
    // Người đang tập lên trước, người đã nghỉ xuống cuối.
    .sort((a, b) => Number(a.member.archived) - Number(b.member.archived));

  return (
    <dialog
      ref={dialog}
      className="dialog picker"
      aria-labelledby="picker-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="picker-title">{title}</h2>
      <input
        type="search"
        aria-label="Tìm theo tên"
        placeholder="Tìm theo tên"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul className="list">
        {matches.map((view) => (
          <li key={view.member.id} className="row">
            <button type="button" className="row-main" onClick={() => onPick(view)}>
              <span className="member-name">{view.member.name}</span>
              <span className="row-detail">
                <StatusText view={view} />
              </span>
            </button>
          </li>
        ))}
        {matches.length === 0 && <li className="empty-line">Không có tên nào khớp.</li>}
      </ul>
      <button type="button" className="button" onClick={onClose}>
        Đóng
      </button>
    </dialog>
  );
}
