import { ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'wouter';
import { addDays, WEEKDAYS } from '../../domain/dates';
import type { Lesson } from '../../domain/schema';
import { searchable } from '../../domain/text';
import {
  daysOfFocus,
  focusesOf,
  focusKey,
  focusOn,
  formatWeek,
  formatWeekDates,
  groupByWeek,
  lessonId,
  summarizeLesson,
  trainingWeekOf,
  weekStart,
} from '../../domain/training';
import { Chips } from '../../ui/fields';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';
import { TrainingEmpty, TrainingTabs } from './TrainingTabs';

const ALL = '';

export function LessonsPage() {
  const { lessons, settings, today, allows } = useAppData();
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState(ALL);

  const focuses = focusesOf(settings.weekFocus);
  const thisWeek = trainingWeekOf(today);
  const isFiltering = query.trim() !== '' || focus !== ALL;
  const needle = searchable(query);
  const shown = lessons.filter(
    (lesson) =>
      (focus === ALL || focusKey(lesson.focus) === focusKey(focus)) &&
      searchable(`${lesson.focus} ${formatWeek(lesson)} ${lesson.content}`).includes(needle),
  );
  const weeks = groupByWeek(shown).filter(
    ({ month, week }) => isFiltering || month !== thisWeek.month || week !== thisWeek.week,
  );

  return (
    <Page
      title="Giáo án"
      actions={
        allows('lessons') && (
          <Link href="/training/new" className="button on-dark">
            <Plus aria-hidden /> Soạn
          </Link>
        )
      }
    >
      <TrainingTabs current="/training" />
      {lessons.length === 0 ? (
        <TrainingEmpty what="giáo án" />
      ) : (
        <>
          <input
            type="search"
            className="search"
            aria-label="Tìm trong giáo án"
            placeholder="Tìm bài, tuần, dụng cụ…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Chips<string>
            even={focuses.length <= 3}
            label="Lọc theo nội dung"
            options={[
              { value: ALL, label: 'Tất cả' },
              ...focuses.map((name) => ({ value: name, label: name })),
            ]}
            selected={[focus]}
            onSelect={setFocus}
          />
          {!isFiltering && <ThisWeek />}
          {weeks.map((week) => (
            <Section
              key={`${week.month}_${week.week}`}
              title={formatWeek(week)}
              aside={formatWeekDates(week)}
            >
              <ul className="list">
                {week.lessons.map((lesson) => (
                  <LessonRow key={lesson.id} lesson={lesson} />
                ))}
              </ul>
            </Section>
          ))}
          {isFiltering && weeks.length === 0 && (
            <p className="empty-line">Không có giáo án nào khớp.</p>
          )}
        </>
      )}
    </Page>
  );
}

/** Tuần đang dạy: đủ các nội dung trong tuần, kể cả nội dung chưa soạn. */
function ThisWeek() {
  const { lessons, settings, today, allows } = useAppData();
  const { weekFocus } = settings;
  const week = trainingWeekOf(today);
  const start = weekStart(week);
  const planned = new Set(focusesOf(weekFocus).map((focus) => lessonId(week, focus)));
  const extra = lessons.filter(
    (lesson) => lesson.month === week.month && lesson.week === week.week && !planned.has(lesson.id),
  );

  return (
    <Section title="Tuần này" aside={`${formatWeek(week)}, ${formatWeekDates(week)}`}>
      <ul className="list">
        {focusesOf(weekFocus).map((focus) => {
          const lesson = lessons.find((item) => item.id === lessonId(week, focus));
          if (lesson) return <LessonRow key={focus} lesson={lesson} />;
          if (!allows('lessons'))
            return (
              <li key={focus} className="row">
                <div className="row-main">
                  <span className="member-name">{focus}</span>
                  <span className="row-detail">Chưa soạn</span>
                </div>
              </li>
            );
          const date = WEEKDAYS.map((_, index) => addDays(start, index)).find(
            (day) => focusKey(focusOn(day, weekFocus)) === focusKey(focus),
          );
          return (
            <li key={focus} className="row">
              <Link href={`/training/new/${date}`} className="row-main">
                <span className="member-name">{focus}</span>
                <span className="row-detail">
                  <span>{daysOfFocus(focus, weekFocus)}</span>
                  <span>Chưa soạn, bấm để soạn</span>
                </span>
              </Link>
              <Plus className="row-arrow" aria-hidden />
            </li>
          );
        })}
        {extra.map((lesson) => (
          <LessonRow key={lesson.id} lesson={lesson} />
        ))}
      </ul>
    </Section>
  );
}

function LessonRow({ lesson }: { lesson: Lesson }) {
  const { settings } = useAppData();
  const days = daysOfFocus(lesson.focus, settings.weekFocus);
  const summary = summarizeLesson(lesson.content);
  return (
    <li className="row">
      <Link href={`/training/lessons/${lesson.id}`} className="row-main">
        <span className="member-name">
          {lesson.focus}
          {days && <span className="days">{days}</span>}
        </span>
        {summary && <span className="row-summary">{summary}</span>}
      </Link>
      <ChevronRight className="row-arrow" aria-hidden />
    </li>
  );
}
