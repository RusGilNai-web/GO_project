# Гошка — фронтенд

Мобильное веб-приложение для игры в го. React, TypeScript, Vite, Tailwind, React Router.
Макет — Figma, страницы Design System и App Screens.

```bash
npm install
npm run dev      # разработка
npm run build    # проверка типов и сборка в dist
```

## Публикация

Пуш в `main` или `claude/home-and-match` собирает сайт и выкладывает его на GitHub Pages:
https://rusgilnai-web.github.io/GO_project/. Настройка — `.github/workflows/pages.yml`.

## Как устроено

| Папка | Что внутри |
| --- | --- |
| `src/pages` | Экраны, по одному на адрес из `src/app/router.tsx` |
| `src/components` | Общие компоненты: кнопки, поля, окна, шторки |
| `src/features` | Части отдельных сценариев: доска, настройка партии, вход |
| `src/api/types.ts` | **Контракт с сервером**: типы данных и интерфейс `Api` |
| `src/api/mock` | Заглушка сервера в браузере |
| `src/styles/index.css` | Цвета, шрифты и тени из Figma |

Цвета и размеры текста берутся только из токенов: `bg-card`, `text-ink-secondary`, `type-small`.

## Движение

Длительности и кривые взяты со страницы Motion в Figma и собраны в `src/styles/motion.css`.
Переходы между экранами включаются сами, правила — в `src/app/navigationMotion.ts`.
Системную настройку «Уменьшение движения» приложение учитывает.

## Пробная тёмная тема

Её нет в макете, поэтому она лежит отдельно. Чтобы убрать: удалить `src/features/theme`, строку
с `dark.css` в `src/styles/index.css`, `<ThemeToggle />` в `src/components/HeaderActions.tsx`,
иконки `sun` и `moon` и скрипт темы в `index.html`.

## Подключение бэкенда

Экраны обращаются только к `api` из `src/api/index.ts`. Нужно написать вторую реализацию
интерфейса `Api` и подставить её вместо `mockApi`. Экраны при этом не меняются.

- Правила го, счёт, часы и очередь хода считает сервер.
- Ожидаемый отказ (ход занят, никнейм занят) — это `{ ok: false, error }`.
- Сбой сети — отклонённый промис.

## Состояния для показа

Заглушка живёт в памяти: обновление страницы сбрасывает всё, кроме входа в аккаунт.

| Адрес | Что показывает |
| --- | --- |
| `/?demo=empty`, `/?demo=invite` | Нет партий, баннер приглашения |
| `/games/darya?demo=undo`, `pause`, `passed` | Запрос отмены, запрос паузы, соперник спасовал |
| `/games/aleksandr?demo=lost`, `check`, `sync`, `rejected`, `opponent-lost` | Потеря связи |
| `/games/scoring/scoring`, с `?demo=changed`, `disagree` | Подсчёт, изменённая разметка, несогласие |
| `/games/won/result`, с `?demo=rematch`, `declined` | Победа, предложение реванша, отказ |
| `/games/darya/result?demo=resigned`, `timeout` | Поражение |
| `/invites/link`, `darya`, `mine`, `taken`, `cancelled` | Приглашения |
| `/friends?demo=empty`, `only-request` | Списки друзей |
| `?demo=offline` на любом экране | Ошибка загрузки или отправки |

Вход: любая почта и пароль. Ошибки: пароль `wrongpass`, почта `taken@example.com`,
код `000000` (неверный) и `111111` (истёк), никнейм «Саша» (занят), ID друга `20496`, `20511`, `20901`.
