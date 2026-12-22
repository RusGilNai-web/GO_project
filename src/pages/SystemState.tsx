import { Button, ButtonLink, TextLink } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { Page } from '../components/Page'

const texts = {
  offline: ['Ошибка подключения', 'Проверьте интернет-соединение и попробуйте снова'],
  error: ['Что-то пошло не так', 'Не удалось выполнить действие. Попробуйте позже'],
  'invite-unavailable': ['Приглашение недоступно', 'Попросите соперника отправить новое приглашение'],
  'invite-own': ['Это ваше приглашение', 'Отправьте ссылку сопернику, чтобы начать партию'],
  'invite-taken': ['Не удалось присоединиться', 'К партии уже присоединился другой игрок'],
  'not-found': ['Страница не найдена', 'Проверьте адрес или вернитесь на главную'],
} as const

/** Полноэкранная ошибка. Повтор показываем только там, где он поможет. */
export function SystemState({ kind, onRetry }: { kind: keyof typeof texts; onRetry?: () => void }) {
  const [title, text] = texts[kind]
  return (
    <Page
      documentTitle={title}
      bottomClassName={onRetry ? 'gap-1 pb-3' : undefined}
      bottom={
        onRetry ? (
          <>
            <Button onClick={onRetry}>Попробовать снова</Button>
            <TextLink to="/">На главную</TextLink>
          </>
        ) : (
          <ButtonLink to="/" replace>На главную</ButtonLink>
        )
      }
    >
      <EmptyState image="offline" width={343} height={291} large className="gap-6 pt-15 text-balance" title={title} text={text} />
    </Page>
  )
}
