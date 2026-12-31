import { parseLesson } from '../../domain/training';

/** Hiện giáo án dễ đọc trong lúc dạy: tên phần đậm, từng bài một dòng. */
export function LessonText({ content }: { content: string }) {
  return (
    <div className="lesson">
      {parseLesson(content).map(({ kind, text }, index) =>
        kind === 'heading' ? (
          <h2 key={index}>{text}</h2>
        ) : (
          <p key={index} className={kind}>
            {text}
          </p>
        ),
      )}
    </div>
  );
}
