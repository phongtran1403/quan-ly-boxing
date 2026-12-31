import { useEffect, useRef, useState, type ReactNode } from 'react';
import { searchable } from '../domain/text';

export interface PickerItem {
  id: string;
  title: string;
  detail?: ReactNode;
  /** Chữ dùng để tìm, ngoài tên. */
  keywords?: string;
}

interface PickerProps {
  title: string;
  searchLabel: string;
  items: readonly PickerItem[];
  onPick(id: string): void;
  onClose(): void;
}

/** Hộp thoại chọn một mục trong danh sách dài, có ô tìm kiếm. */
export function Picker({ title, searchLabel, items, onPick, onClose }: PickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  useEffect(() => dialog.current?.showModal(), []);

  const needle = searchable(query);
  const matches = items.filter((item) =>
    searchable(`${item.title} ${item.keywords ?? ''}`).includes(needle),
  );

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
        aria-label={searchLabel}
        placeholder={searchLabel}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul className="list">
        {matches.map((item) => (
          <li key={item.id} className="row">
            <button type="button" className="row-main" onClick={() => onPick(item.id)}>
              <span className="member-name">{item.title}</span>
              {item.detail && <span className="row-detail">{item.detail}</span>}
            </button>
          </li>
        ))}
        {matches.length === 0 && <li className="empty-line">Không có mục nào khớp.</li>}
      </ul>
      <button type="button" className="button" onClick={onClose}>
        Đóng
      </button>
    </dialog>
  );
}
