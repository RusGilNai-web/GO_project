import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'

export function ListError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert">
      <EmptyState image="offline" width={202} height={171} large className="gap-5 pt-4" title="Не удалось загрузить список" text="Проверьте интернет-соединение и повторите попытку">
        <Button onClick={onRetry}>Попробовать снова</Button>
      </EmptyState>
    </div>
  )
}
