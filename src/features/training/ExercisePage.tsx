import { Pencil } from 'lucide-react';
import { Link, Redirect } from 'wouter';
import { EXERCISE_KINDS, LEVELS } from '../../domain/training';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';
import { LessonText } from './LessonText';

export function ExercisePage({ id }: { id: string }) {
  const { exercises, allows } = useAppData();
  const exercise = exercises.find((item) => item.id === id);
  if (!exercise) return <Redirect to="/training/library" replace />;
  const { kind, title, group, equipment, level, description } = exercise;
  return (
    <Page
      title={EXERCISE_KINDS[kind]}
      subtitle={group}
      backTo={`/training/library/${kind}`}
      actions={
        allows('lessons') && (
          <Link
            href={`/training/exercises/${id}/edit`}
            className="icon-button on-dark"
            aria-label="Sửa bài tập"
          >
            <Pencil aria-hidden />
          </Link>
        )
      }
    >
      <h2 className="exercise-title">{title}</h2>
      {(level || equipment) && (
        <p className="row-detail">
          {level && <span className={`level ${level}`}>{LEVELS[level]}</span>}
          {equipment && <span>{equipment}</span>}
        </p>
      )}
      {description && <LessonText content={description} />}
    </Page>
  );
}
