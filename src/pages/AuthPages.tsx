import { useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { api } from '../api'
import { Button, TextLink } from '../components/Button'
import { Icon } from '../components/Icon'
import { BottomPanel, Header } from '../components/Page'
import { TextField } from '../components/TextField'
import { checkNickname } from '../features/nickname'
import { formatSeconds } from '../format'
import { useBack } from '../hooks/useBack'
import { useCountdown } from '../hooks/useCountdown'

const RESEND_DELAY = 60_000
const OFFLINE = 'Нет соединения. Проверьте сеть и повторите'

/** `from` — экран, с которого пришли: после входа возвращаем на него. */
interface AuthState {
  from?: string
  email?: string
}

const useAuthState = () => (useLocation().state ?? {}) as AuthState

const emailError = (email: string) =>
  /^\S+@\S+\.\S+$/.test(email.trim()) ? null : 'Введите адрес в формате name@example.com'

function passwordHint(password: string) {
  const left = 8 - password.length
  if (password && left > 0) return `Минимум 8 символов · осталось ${left}`
  return password ? 'Не менее 8 символов' : undefined
}

interface FormPageProps {
  title: string
  step?: number
  onBack: () => void
  onSubmit: () => void
  bottom: ReactNode
  children: ReactNode
}

function FormPage({ title, step, onBack, onSubmit, bottom, children }: FormPageProps) {
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        onSubmit()
      }}
      className="app-column relative"
    >
      <title>{`${title} — Гошка`}</title>
      <main className="flex flex-1 flex-col px-4 pt-6 pb-6">
        <Header onBack={onBack} right={step && <span className="type-small-strong text-ink-secondary">Шаг {step} из 3</span>} />
        {/* key перезапускает подъём формы на каждом шаге. */}
        <div key={title} className="animate-form [--rise:38px]">
          <h1 className="auth-title type-page mt-49.5">{title}</h1>
          {children}
        </div>
      </main>
      <BottomPanel className="gap-1 pb-6">{bottom}</BottomPanel>
    </form>
  )
}

const FormError = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="type-small animate-appear text-negative">{children}</p>
)

export function LoginPage() {
  const state = useAuthState()
  const back = useBack()
  const navigate = useNavigate()
  const [email, setEmail] = useState(state.email ?? '')
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState(false)
  const [status, setStatus] = useState<'idle' | 'sending' | 'wrong-credentials' | 'failed'>('idle')
  const problem = emailError(email)
  const sending = status === 'sending'

  async function submit() {
    if (problem || !password) return
    setStatus('sending')
    try {
      const result = await api.session.login(email.trim(), password)
      if (!result.ok) return setStatus(result.error)
      navigate(state.from ?? '/', { replace: true })
    } catch {
      setStatus('failed')
    }
  }

  return (
    <FormPage
      title="Вход в Гошку"
      onBack={back}
      onSubmit={submit}
      bottom={
        <>
          <Button type="submit" disabled={Boolean(problem) || !password} loading={sending && 'Входим…'}>
            Войти
          </Button>
          {!sending && (
            <TextLink to="/register" state={state} replace className="-mb-2">Зарегистрироваться</TextLink>
          )}
        </>
      }
    >
      <div className="mt-6 flex flex-col gap-4">
        <TextField
          label="Электронная почта"
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
          value={email}
          disabled={sending}
          onBlur={() => setTouched(true)}
          onChange={(event) => {
            setEmail(event.target.value)
            setStatus('idle')
          }}
          error={touched && email && problem}
        />
        <TextField
          label="Пароль"
          type="password"
          autoComplete="current-password"
          placeholder="Введите пароль"
          value={password}
          disabled={sending}
          onChange={(event) => {
            setPassword(event.target.value)
            setStatus('idle')
          }}
        />
        {status === 'wrong-credentials' && <FormError>Неверная почта или пароль</FormError>}
        {status === 'failed' && <FormError>{OFFLINE} вход</FormError>}
      </div>
    </FormPage>
  )
}

export function RegisterPage() {
  const state = useAuthState()
  const back = useBack()
  const navigate = useNavigate()
  const [email, setEmail] = useState(state.email ?? '')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [touched, setTouched] = useState({ email: false, repeat: false })
  const [status, setStatus] = useState<'idle' | 'sending' | 'email-taken' | 'failed'>('idle')

  const problem = emailError(email)
  // Сервер хранит не больше 72 байт пароля.
  const tooLong = new TextEncoder().encode(password).length > 72
  const ready = !problem && password.length >= 8 && !tooLong && repeat === password
  const sending = status === 'sending'

  async function submit() {
    if (!ready) return
    setStatus('sending')
    try {
      const result = await api.session.requestCode(email.trim(), password)
      if (!result.ok) return setStatus(result.error)
      navigate('/register/confirm', { state: { ...state, email: email.trim() } })
    } catch {
      setStatus('failed')
    }
  }

  return (
    <FormPage
      title="Регистрация"
      step={1}
      onBack={back}
      onSubmit={submit}
      bottom={
        <>
          <Button type="submit" disabled={!ready || status === 'email-taken'} loading={sending && 'Отправляем код…'}>
            Получить код
          </Button>
          {!sending && (
            <TextLink to="/login" state={{ ...state, email }} replace className="-mb-2">Уже есть аккаунт? Войти</TextLink>
          )}
        </>
      }
    >
      <div className="mt-6 flex flex-col gap-4">
        <TextField
          label="Электронная почта"
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
          value={email}
          disabled={sending}
          onBlur={() => setTouched({ ...touched, email: true })}
          onChange={(event) => {
            setEmail(event.target.value)
            setStatus('idle')
          }}
          error={status === 'email-taken' ? 'Эта почта уже зарегистрирована' : touched.email && email && problem}
        />
        <TextField
          label="Пароль"
          type="password"
          autoComplete="new-password"
          placeholder="Введите пароль"
          value={password}
          disabled={sending}
          onChange={(event) => setPassword(event.target.value)}
          hint={passwordHint(password)}
          error={tooLong && 'Пароль длиннее 72 байт. Сократите его'}
        />
        <TextField
          label="Повторите пароль"
          type="password"
          autoComplete="new-password"
          placeholder="Повторите пароль"
          value={repeat}
          disabled={sending}
          onBlur={() => setTouched({ ...touched, repeat: true })}
          onChange={(event) => setRepeat(event.target.value)}
          error={touched.repeat && repeat && repeat !== password && 'Пароли не совпадают'}
        />
        {status === 'failed' && <FormError>Не удалось отправить код. Попробуйте ещё раз</FormError>}
      </div>
    </FormPage>
  )
}

const codeErrors = {
  'wrong-code': 'Неверный код',
  'expired-code': 'Код истёк. Запросите новый',
}

export function ConfirmEmailPage() {
  const state = useAuthState()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'failed' | keyof typeof codeErrors>('idle')
  const [resendAt, setResendAt] = useState(() => Date.now() + RESEND_DELAY)
  const wait = useCountdown(resendAt)
  if (!state.email) return <Navigate to="/register" replace />
  const { email } = state
  const error = status in codeErrors && codeErrors[status as keyof typeof codeErrors]

  async function submit() {
    if (code.length < 6) return
    setStatus('sending')
    try {
      const result = await api.session.confirmCode(email, code)
      if (!result.ok) {
        // Истёкший код меняем сразу, не дожидаясь таймера.
        if (result.error === 'expired-code') setResendAt(0)
        return setStatus(result.error)
      }
      navigate('/register/nickname', { state, replace: true })
    } catch {
      setStatus('failed')
    }
  }

  async function resend() {
    try {
      await api.session.resendCode(email)
      setCode('')
      setStatus('idle')
      setResendAt(Date.now() + RESEND_DELAY)
    } catch {
      setStatus('failed')
    }
  }

  return (
    <FormPage
      title="Подтвердите почту"
      step={2}
      onBack={() => navigate('/login', { state, replace: true })}
      onSubmit={submit}
      bottom={
        <Button type="submit" disabled={code.length < 6 || Boolean(error)} loading={status === 'sending' && 'Проверяем код…'}>
          Подтвердить
        </Button>
      }
    >
      <p className="type-small mt-1.5 text-ink-secondary">Отправили код на {email}</p>
      <div className="mt-6 flex flex-col items-start gap-1">
        <TextField
          label="Код из письма"
          className="w-full"
          placeholder="6 цифр"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code.replace(/^(\d{3})(\d)/, '$1 $2')}
          disabled={status === 'sending'}
          onChange={(event) => {
            setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
            setStatus('idle')
          }}
          hint="Код действует 10 минут"
          error={error}
        />
        {wait > 0 ? (
          <p className="type-small-strong flex h-11 items-center text-ink-secondary tabular-nums">
            Отправить повторно через {formatSeconds(wait)}
          </p>
        ) : (
          <button type="button" onClick={resend} className="type-small-strong h-11 cursor-pointer text-accent">
            Отправить код повторно
          </button>
        )}
        {status === 'failed' && <FormError>{OFFLINE} отправку</FormError>}
      </div>
    </FormPage>
  )
}

export function NicknamePage() {
  const state = useAuthState()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [touched, setTouched] = useState(false)
  const [status, setStatus] = useState<'idle' | 'saving' | 'name-taken' | 'failed'>('idle')
  if (!state.email) return <Navigate to="/register" replace />
  const problem = checkNickname(name)

  async function submit() {
    if (problem) return
    setStatus('saving')
    try {
      const result = await api.session.setNickname(name.trim())
      if (!result.ok) return setStatus(result.error)
      navigate(state.from ?? '/', { replace: true })
    } catch {
      setStatus('failed')
    }
  }

  return (
    <FormPage
      title="Выберите никнейм"
      step={3}
      onBack={() => navigate('/login', { state, replace: true })}
      onSubmit={submit}
      bottom={
        <Button type="submit" disabled={Boolean(problem) || status === 'name-taken'} loading={status === 'saving' && 'Сохраняем…'}>
          Завершить регистрацию
        </Button>
      }
    >
      <p className="type-small-strong mt-1.5 flex h-6 items-center gap-1.5 text-accent">
        <Icon name="check" size={20} />
        Почта подтверждена
      </p>
      <div className="mt-6 flex flex-col gap-4">
        <TextField
          label="Никнейм"
          autoComplete="nickname"
          value={name}
          disabled={status === 'saving'}
          onBlur={() => setTouched(true)}
          onChange={(event) => {
            setName(event.target.value)
            setStatus('idle')
          }}
          hint="От 3 до 24 символов"
          error={status === 'name-taken' ? 'Этот никнейм уже занят. Выберите другой' : touched && name && problem}
        />
        {status === 'failed' && <FormError>Не удалось сохранить никнейм. Попробуйте ещё раз</FormError>}
      </div>
    </FormPage>
  )
}
