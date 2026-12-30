import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

interface ConfirmOptions {
  title: string;
  message: string;
  /** Tên hành động trên nút, ví dụ "Xoá học viên". */
  action: string;
  danger?: boolean;
}

interface Feedback {
  toast(message: string): void;
  confirm(options: ConfirmOptions): Promise<boolean>;
}

const FeedbackContext = createContext<Feedback | null>(null);
const TOAST_MS = 3500;

interface PendingConfirm extends ConfirmOptions {
  resolve(accepted: boolean): void;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const toast = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(null), TOAST_MS);
  }, []);
  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );
  const feedback = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  const close = (accepted: boolean) => {
    pending?.resolve(accepted);
    setPending(null);
  };

  return (
    <FeedbackContext value={feedback}>
      {children}
      <div className="toast-region" role="status">
        {message && <p className="toast">{message}</p>}
      </div>
      {pending && <ConfirmDialog options={pending} onClose={close} />}
    </FeedbackContext>
  );
}

function ConfirmDialog({
  options,
  onClose,
}: {
  options: ConfirmOptions;
  onClose(accepted: boolean): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose(false);
      }}
    >
      <h2 id="confirm-title">{options.title}</h2>
      <p>{options.message}</p>
      <div className="dialog-actions">
        <button type="button" className="button" onClick={() => onClose(false)}>
          Quay lại
        </button>
        <button
          type="button"
          className={options.danger ? 'button danger' : 'button primary'}
          onClick={() => onClose(true)}
        >
          {options.action}
        </button>
      </div>
    </dialog>
  );
}

export function useFeedback(): Feedback {
  const feedback = useContext(FeedbackContext);
  if (!feedback) throw new Error('useFeedback phải nằm trong FeedbackProvider');
  return feedback;
}
