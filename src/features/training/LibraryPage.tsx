import { ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { groupBy } from '../../domain/collections';
import type { Exercise } from '../../domain/schema';
import { EXERCISE_KINDS, LEVELS, matchesExercise, type ExerciseKind } from '../../domain/training';
import { Chips } from '../../ui/fields';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';
import { TrainingEmpty, TrainingTabs } from './TrainingTabs';

const KINDS = Object.keys(EXERCISE_KINDS) as ExerciseKind[];
const ALL = '';

/** Loại đang xem nằm trên đường dẫn để quay lại từ một bài vẫn đúng chỗ. */
export function LibraryPage({ kind: requested }: { kind?: string }) {
  const { exercises, allows } = useAppData();
  const [, navigate] = useLocation();
  const [query, setQuery] = useState('');
  const isSearching = query.trim() !== '';
  const available = KINDS.filter((kind) => exercises.some((item) => item.kind === kind));
  const kind = KINDS.find((item) => item === requested) ?? available[0] ?? 'technique';

  return (
    <Page
      title="Bài tập"
      actions={
        allows('lessons') && (
          <Link href={`/training/exercises/new/${kind}`} className="button on-dark">
            <Plus aria-hidden /> Thêm
          </Link>
        )
      }
    >
      <TrainingTabs current="/training/library" />
      {exercises.length === 0 ? (
        <TrainingEmpty what="bài tập" />
      ) : (
        <>
          <input
            type="search"
            className="search"
            aria-label="Tìm bài tập"
            placeholder="Tìm trong mọi loại bài"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {isSearching ? (
            <Groups
              items={exercises.filter((item) => matchesExercise(item, query))}
              groupOf={(item) => EXERCISE_KINDS[item.kind]}
            />
          ) : (
            <>
              <Chips
                label="Loại bài tập"
                options={available.map((value) => ({ value, label: EXERCISE_KINDS[value] }))}
                selected={[kind]}
                onSelect={(value) => navigate(`/training/library/${value}`, { replace: true })}
              />
              <KindList key={kind} items={exercises.filter((item) => item.kind === kind)} />
            </>
          )}
        </>
      )}
    </Page>
  );
}

function KindList({ items }: { items: readonly Exercise[] }) {
  const [filter, setFilter] = useState(ALL);
  const levels = Object.entries(LEVELS)
    .filter(([level]) => items.some((item) => item.level === level))
    .map(([value, label]) => ({ value, label }));
  const equipment = [...new Set(items.map((item) => item.equipment).filter(Boolean))].map(
    (name) => ({ value: name, label: name }),
  );
  const options = levels.length > 0 ? levels : equipment;
  return (
    <>
      {options.length > 1 && (
        <Chips<string>
          label={levels.length > 0 ? 'Lọc theo độ khó' : 'Lọc theo dụng cụ'}
          options={[{ value: ALL, label: 'Tất cả' }, ...options]}
          selected={[filter]}
          onSelect={setFilter}
        />
      )}
      <Groups
        items={items.filter(
          (item) => filter === ALL || item.level === filter || item.equipment === filter,
        )}
        groupOf={(item) => item.group || EXERCISE_KINDS[item.kind]}
      />
    </>
  );
}

function Groups({
  items,
  groupOf,
}: {
  items: readonly Exercise[];
  groupOf(item: Exercise): string;
}) {
  if (items.length === 0) return <p className="empty-line">Không có bài nào khớp.</p>;
  return [...groupBy(items, groupOf)].map(([group, members]) => (
    <Section key={group} title={group} aside={`${members.length} mục`}>
      <ul className="list">
        {members.map((exercise) => (
          <ExerciseRow key={exercise.id} exercise={exercise} />
        ))}
      </ul>
    </Section>
  ));
}

function ExerciseRow({ exercise }: { exercise: Exercise }) {
  const { id, title, level, equipment, description, kind } = exercise;
  return (
    <li className="row">
      <Link href={`/training/exercises/${id}`} className="row-main">
        <span className="member-name">{title}</span>
        {(level || equipment) && (
          <span className="row-detail">
            {level && <span className={`level ${level}`}>{LEVELS[level]}</span>}
            {equipment && <span>{equipment}</span>}
          </span>
        )}
        {description && kind !== 'guide' && <span className="row-summary">{description}</span>}
      </Link>
      <ChevronRight className="row-arrow" aria-hidden />
    </li>
  );
}
