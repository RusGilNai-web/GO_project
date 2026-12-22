export function Snackbar({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="type-small mt-auto -mb-2 flex h-14 shrink-0 items-center justify-between rounded-xl bg-ink pl-4 text-bg">
      {text}
      <button type="button" onClick={onRetry} className="type-small-strong h-11 cursor-pointer px-4.5 text-action">
        Повторить
      </button>
    </div>
  )
}
