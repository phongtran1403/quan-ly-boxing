import { ListPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Redirect } from 'wouter';
import { repository } from '../../data';
import type { ISODate } from '../../domain/dates';
import type { Lesson } from '../../domain/schema';
import {
  EXERCISE_KINDS,
  exerciseAsLines,
  focusesOf,
  focusKey,
  focusOn,
  formatWeek,
  formatWeekDates,
  lessonId,
  nextFreeWeek,
  trainingWeekOf,
  weeksIn,
} from '../../domain/training';
import { useFeedback } from '../../ui/Feedback';
import { Chips, Field, TextArea } from '../../ui/fields';
import { useGoBack } from '../../ui/navigation';
import { Page } from '../../ui/Page';
import { Picker } from '../../ui/Picker';
import { useAppData } from '../AppData';

type LessonDraft = Pick<Lesson, 'month' | 'week' | 'focus' | 'content'>;

/** `date` = soạn cho đúng ngày đó; không có thì lấy tuần gần nhất chưa soạn. */
export function NewLessonPage({ date }: { date?: ISODate }) {
  const { lessons, settings, today } = useAppData();
  const [initial] = useState<LessonDraft>(() => {
    const focus =
      (date && focusOn(date, settings.weekFocus)) || focusesOf(settings.weekFocus)[0] || 'Buổi tập';
    const week = date ? trainingWeekOf(date) : nextFreeWeek(lessons, focus, today);
    return { ...week, focus, content: '' };
  });
  return <LessonForm title="Soạn giáo án" initial={initial} />;
}

export function CopyLessonPage({ id }: { id: string }) {
  const { lessons, today } = useAppData();
  const [initial] = useState<LessonDraft | null>(() => {
    const source = lessons.find((item) => item.id === id);
    if (!source) return null;
    const { focus, content } = source;
    return { ...nextFreeWeek(lessons, focus, today), focus, content };
  });
  if (!initial) return <Redirect to="/training" replace />;
  return <LessonForm title="Dùng lại giáo án" initial={initial} />;
}

export function EditLessonPage({ id }: { id: string }) {
  const lesson = useAppData().lessons.find((item) => item.id === id);
  if (!lesson) return <Redirect to="/training" replace />;
  return <LessonForm title="Sửa giáo án" initial={lesson} existing={lesson} />;
}

function LessonForm({
  title,
  initial,
  existing,
}: {
  title: string;
  initial: LessonDraft;
  existing?: Lesson;
}) {
  const { lessons, exercises, settings } = useAppData();
  const { toast, confirm } = useFeedback();
  const goBack = useGoBack('/training');
  const [draft, setDraft] = useState<LessonDraft>(initial);
  const [isPicking, setIsPicking] = useState(false);
  const set = (patch: Partial<LessonDraft>) => setDraft({ ...draft, ...patch });

  const usual = focusesOf(settings.weekFocus);
  const focuses = usual.some((name) => focusKey(name) === focusKey(initial.focus))
    ? usual
    : [...usual, initial.focus];
  const id = lessonId(draft, draft.focus);
  const isTaken = id !== existing?.id && lessons.some((lesson) => lesson.id === id);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const content = draft.content.trim();
    if (!content || isTaken) return;
    const { month, week, focus } = draft;
    const order = focuses.findIndex((name) => focusKey(name) === focusKey(focus));
    await repository.saveLesson({ id, month, week, focus, content, order }, existing?.id ?? null);
    toast('Đã lưu giáo án.');
    goBack();
  };

  const remove = async () => {
    if (!existing) return;
    const accepted = await confirm({
      title: 'Xoá giáo án này?',
      message: `${existing.focus}, ${formatWeek(existing)}.`,
      action: 'Xoá giáo án',
      danger: true,
    });
    if (!accepted) return;
    await repository.remove('lessons', [existing.id]);
    toast('Đã xoá giáo án.');
    goBack();
  };

  return (
    <Page
      title={title}
      subtitle={`${formatWeek(draft)}, ${formatWeekDates(draft)}`}
      backTo="/training"
    >
      <form className="form" onSubmit={(event) => void submit(event)}>
        <Field label="Tháng">
          {(fieldId) => (
            <input
              id={fieldId}
              type="month"
              required
              value={draft.month}
              onChange={({ target: { value } }) =>
                value && set({ month: value, week: Math.min(draft.week, weeksIn(value)) })
              }
            />
          )}
        </Field>
        <Chips
          even
          label="Tuần"
          options={Array.from({ length: weeksIn(draft.month) }, (_, index) => ({
            value: index + 1,
            label: `Tuần ${index + 1}`,
          }))}
          selected={[draft.week]}
          onSelect={(week) => set({ week })}
        />
        <Chips
          label="Nội dung buổi tập"
          options={focuses.map((name) => ({ value: name, label: name }))}
          selected={focuses.filter((name) => focusKey(name) === focusKey(draft.focus))}
          onSelect={(focus) => set({ focus })}
        />
        {isTaken && (
          <p className="error" role="alert">
            {formatWeek(draft)} đã có giáo án {draft.focus}. Hãy chọn tuần khác hoặc sửa bản đó.
          </p>
        )}
        <TextArea
          label="Giáo án"
          rows={16}
          value={draft.content}
          onChange={(content) => set({ content })}
          hint="Đầu dòng gõ * để mở phần mới, gõ - hoặc 1. cho từng bài, gõ + cho ý con."
        />
        {exercises.length > 0 && (
          <button type="button" className="button add-line" onClick={() => setIsPicking(true)}>
            <ListPlus aria-hidden /> Chèn bài từ thư viện
          </button>
        )}
        <button type="submit" className="button primary" disabled={isTaken}>
          Lưu giáo án
        </button>
        {existing && (
          <button type="button" className="button danger-text" onClick={() => void remove()}>
            Xoá giáo án
          </button>
        )}
      </form>
      {isPicking && (
        <Picker
          title="Chèn bài nào?"
          searchLabel="Tìm bài tập"
          items={exercises
            .filter((exercise) => exercise.kind !== 'guide')
            .map(({ id: exerciseId, title: name, kind, group, equipment, description }) => ({
              id: exerciseId,
              title: name,
              detail: [EXERCISE_KINDS[kind], group, equipment].filter(Boolean).join(' · '),
              keywords: `${EXERCISE_KINDS[kind]} ${group} ${equipment} ${description}`,
            }))}
          onClose={() => setIsPicking(false)}
          onPick={(exerciseId) => {
            setIsPicking(false);
            const exercise = exercises.find((item) => item.id === exerciseId);
            if (!exercise) return;
            set({
              content: [draft.content.trimEnd(), exerciseAsLines(exercise)]
                .filter(Boolean)
                .join('\n'),
            });
            toast('Đã chèn vào cuối giáo án.');
          }}
        />
      )}
    </Page>
  );
}
