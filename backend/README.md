# Backend Go MVP

FastAPI + наш Python-движок + GNU Go/KataGo через GTP. SQLite локально, PostgreSQL на Render.
Ветка staging содержит исходный фронт и бэкенд. Docker собирает интерфейс непосредственно из исходников и отдаёт его на одном домене с API и WS.

## Быстрый локальный запуск
Из корня репозитория:
```bash
npm ci
VITE_API_URL=/ VITE_USE_MOCK_API=false npm run build
mkdir -p backend/demo
cp -a dist/. backend/demo/
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
GO_DEV_MAIL=1 python -m uvicorn app.main:app --port 8000
```
Открыть http://localhost:8000/ ; Swagger: /docs ; health: /health.
GO_DEV_MAIL=1 выводит коды в локальный терминал, на публичном сервере выключен.
Для реального бота установите GNU Go и задайте GO_BOT_ENGINE=gnugo; для KataGo — см. docs/backend-deploy.md.

## Структура
- app/engine.py — правила, группы, дамэ, взятие, суперко, подсчёт;
- app/games.py — состояние партии, часы, пас, координация действий;
- app/storage.py — SQLite/PostgreSQL, транзакции;
- app/bot.py — внешние GTP-движки и резервный бот;
- app/auth.py — токены, пароли, почтовый код, уведомления;
- app/main.py — HTTP/WS/API.

```bash
cd backend
python -m unittest discover -s tests -v
```
Docker Compose (из backend): скопируйте .env.example в .env, задайте POSTGRES_PASSWORD случайным hex-паролем, GO_DEV_MAIL=1 только локально и выполните docker compose up --build. Dockerfile находится в корне и сам собирает React.

Тестовый Render Blueprint: бесплатные Web Service + PostgreSQL, на одном домене; временная база истекает через 30 дней. Регистрация по email требует отдельной настройки SMTP/Brevo; гостевые партии доступны сразу.
