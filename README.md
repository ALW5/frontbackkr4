# Практики 19–23 — Фронтенд и бэкенд разработка

## Структура

```
├── practice-19/   PostgreSQL CRUD API
├── practice-20/   MongoDB CRUD API
├── practice-21/   Redis кэширование + HTML-демо
├── practice-22/   Балансировка нагрузки (Nginx)
└── practice-23/   Docker Compose (контейнеризация)
```

---

## Практика 19 — PostgreSQL

**Запуск:**
```bash
# Терминал 1 — база данных
docker run -d --name pg19 \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=password \
  -e POSTGRES_DB=mydatabase \
  -p 5432:5432 postgres

# Терминал 2 — сервер
cd practice-19
npm install
PG_USER=postgres PG_PASSWORD=password node server.js
```

**Просмотр базы — pgAdmin 4:**
1. Скачать: https://www.pgadmin.org/download/
2. Добавить сервер: Host=`localhost`, Port=`5432`, User=`postgres`, Password=`password`
3. Открыть: Servers → localhost → Databases → mydatabase → Schemas → Tables → users
4. Правая кнопка на таблице → **View/Edit Data → All Rows**

---

## Практика 20 — MongoDB

**Запуск:**
```bash
# Терминал 1 — база данных
docker run -d --name mongo20 -p 27017:27017 mongo:7

# Терминал 2 — сервер
cd practice-20
npm install
node server.js
```

**Просмотр базы — MongoDB Compass:**
1. Скачать: https://www.mongodb.com/try/download/compass
2. Подключиться: `mongodb://localhost:27017`
3. Открыть: practice20 → users

---

## Практика 21 — Redis кэширование

**Запуск:**
```bash
# Терминал 1 — Redis
docker run -d --name redis21 -p 6379:6379 redis

# Терминал 2 — сервер
cd practice-21
npm install
node server.js
```

**Открыть HTML-демо:** http://localhost:3000

В браузере:
1. Нажать **"Авто-настройка"** — создаст пользователей и товары
2. Нажать **"GET /api/products"** — увидишь `source: server`
3. Нажать ещё раз — увидишь `source: cache ⚡`
4. Нажать **"PUT товара → инвалидировать кэш"**
5. Снова **"GET /api/products"** — снова `source: server`

---

## Практика 22 — Балансировка Nginx

```bash
cd practice-22
npm install
npm run server1 &   # порт 3001
npm run server2 &   # порт 3002
npm run server3 &   # порт 3003 (резервный)

# Скопировать конфиг и перезапустить Nginx
sudo cp nginx.conf /etc/nginx/nginx.conf
sudo nginx -t && sudo systemctl restart nginx

# Проверка балансировки
for i in {1..6}; do curl -s http://localhost/; echo; done
```

---

## Практика 23 — Docker Compose

```bash
cd practice-23
docker compose up --build

# Проверка балансировки
for i in {1..6}; do curl -s http://localhost/; echo; done

# Остановить backend2 — трафик перейдёт на backend1
docker compose stop backend2
curl -s http://localhost/

# Остановить всё
docker compose down
```
