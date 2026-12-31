import { Copy, Pencil } from 'lucide-react';
import { Link, Redirect } from 'wouter';
import { formatWeek, formatWeekDates, mentionsTechnique } from '../../domain/training';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';
import { LessonText } from './LessonText';

export function LessonPage({ id }: { id: string }) {
  const { lessons, exercises, allows } = useAppData();
  const lesson = lessons.find((item) => item.id === id);
  if (!lesson) return <Redirect to="/training" replace />;
  const techniques = mentionsTechnique(lesson.content)
    ? exercises.filter((exercise) => exercise.kind === 'technique')
    : [];

  return (
    <Page
      title={lesson.focus}
      subtitle={
        <>
          {formatWeek(lesson)}, <span className="nowrap">{formatWeekDates(lesson)}</span>
        </>
      }
      backTo="/training"
      actions={
        allows('lessons') && (
          <Link
            href={`/training/lessons/${id}/edit`}
            className="icon-button on-dark"
            aria-label="Sửa giáo án"
          >
            <Pencil aria-hidden />
          </Link>
        )
      }
    >
      {techniques.length > 0 && (
        <details className="disclosure">
          <summary>Xem các bài Tech</summary>
          <dl className="facts">
            {techniques.map((technique) => (
              <div key={technique.id}>
                <dt>{technique.title}</dt>
                <dd>{technique.description}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <LessonText content={lesson.content} />
      {allows('lessons') && (
        <Link href={`/training/lessons/${id}/copy`} className="button">
          <Copy aria-hidden /> Dùng lại cho tuần khác
        </Link>
      )}
    </Page>
  );
}
