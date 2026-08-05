# GraphQL + React Car Rental API

Full-stack демо оренди авто: **MongoDB / Mongoose** → **GraphQL API** (queries, mutations, relations, subscriptions) → **React** (Apollo Client).

---

## Зміст

1. [Ідея та доменна модель](#1-ідея-та-доменна-модель)
2. [Архітектура (хто з ким говорить)](#2-архітектура-хто-з-ким-говорить)
3. [Структура проєкту — що за що відповідає](#3-структура-проєкту--що-за-що-відповідає)
4. [Механіка шарів](#4-механіка-шарів)
5. [Потік даних: Query](#5-потік-даних-query)
6. [Потік даних: Mutation](#6-потік-даних-mutation)
7. [Потік даних: Subscription](#7-потік-даних-subscription)
8. [GraphQL API surface](#8-graphql-api-surface)
9. [Запуск](#9-запуск)
10. [Стек](#10-стек)
11. [Альтернатива: Code-first](#11-альтернатива-code-first)

---

## 1. Ідея та доменна модель

Три сутності:

| Модель | Призначення | Поля в MongoDB | GraphQL-relations (обчислювані) |
|--------|-------------|----------------|----------------------------------|
| **User** | Користувач: власник авто і/або орендар | `name`, `email` | `cars`, `rentals` |
| **Car** | Авто, виставлене власником | `brand`, `model`, `year`, `owner` → User | `owner`, `rentals` |
| **Rental** | Факт оренди (період) | `from`, `to`, `user` → User, `car` → Car | `user`, `car` |

У БД зберігаються лише **ID посилань** (`ObjectId`). «Розгортання» вкладених об’єктів (`user { name }`, `car { owner { name } }` тощо) робить GraphQL через **relations** — на будь-яку глибину, включно з payload підписки.

```mermaid
erDiagram
  USER ||--o{ CAR : owns
  USER ||--o{ RENTAL : rents
  CAR ||--o{ RENTAL : is_rented

  USER {
    ObjectId _id
    string name
    string email
  }
  CAR {
    ObjectId _id
    string brand
    string model
    number year
    ObjectId owner
  }
  RENTAL {
    ObjectId _id
    date from
    date to
    ObjectId user
    ObjectId car
  }
```

---

## 2. Архітектура (хто з ким говорить)

```mermaid
flowchart TB
  subgraph Client["client/ — React + Vite"]
    UI["App.jsx<br/>форми + списки"]
    Ops["operations.js<br/>gql queries/mutations/subscription"]
    Apollo["apollo.js<br/>HttpLink + WsLink + split"]
    UI --> Ops --> Apollo
  end

  subgraph Server["Node — Apollo Server"]
    Express["server.js<br/>Express + HTTP + WebSocket"]
    Schema["schema/index.js<br/>типи, resolvers, relations"]
    PubSub["pubsub.js<br/>in-memory події"]
    Models["models/*<br/>Mongoose"]
    Express --> Schema
    Schema --> Models
    Schema --> PubSub
  end

  subgraph Data["Дані"]
    Mongo[(MongoDB)]
  end

  Apollo -->|"HTTP :4000/graphql<br/>Query / Mutation"| Express
  Apollo -->|"WS :4000/graphql<br/>Subscription"| Express
  Models --> Mongo
```

**Чому два протоколи на одному path `/graphql`?**

| Операція | Транспорт | Чому |
|----------|-----------|------|
| Query / Mutation | HTTP POST | один запит → одна відповідь |
| Subscription | WebSocket | довге з’єднання, сервер пушить події |

Клієнт у `apollo.js` через `split` сам обирає лінк за типом операції.

---

## 3. Структура проєкту — що за що відповідає

```
graphql-car-rental/
├── config.env.example      # шаблон env (скопіюй у config.env)
├── config.env              # локальний env (у .gitignore)
├── docker-compose.yml      # локальна MongoDB (mongo:7 → :27017)
├── package.json            # залежності та скрипти сервера
├── server.js               # bootstrap: dotenv → Mongo → Express → Apollo → WS
├── pubsub.js               # шина подій для subscriptions
├── models/
│   ├── User.js             # схема/модель User
│   ├── Car.js              # схема/модель Car
│   └── Rental.js           # схема/модель Rental
├── schema/
│   └── index.js            # GraphQL schema (compose + relations + API)
├── examples/
│   ├── *.graphql           # операції під compose-схему
│   └── code-first/         # АЛЬТЕРНАТИВА: code-first схема (не main)
├── scripts/                # smoke / subscription smoke-тести
├── README.md
└── client/                 # окремий npm-проєкт (Vite)
    ├── vite.config.js      # dev-сервер на :3000
    └── src/
        ├── main.jsx        # React root + ApolloProvider
        ├── apollo.js       # клієнт Apollo (HTTP + WS)
        ├── operations.js   # усі gql-операції
        ├── App.jsx         # UI та оркестрація хуків
        └── styles.css
```

| Файл / модуль | Відповідальність | Чого **не** робить |
|---------------|------------------|---------------------|
| `config.env` | Конфіг середовища | Не містить бізнес-логіки |
| `server.js` | Підключення БД, HTTP/WS сервер, CORS, старт Apollo | Не описує поля API |
| `models/*` | Валідація й форма документів у MongoDB | Не знає про GraphQL |
| `schema/index.js` | Типи GraphQL, queries/mutations/subscription, relations, publish події | Не піднімає HTTP-сервер |
| `pubsub.js` | Канал `RENTAL_CREATED` між mutation і subscription | Не пише в БД |
| `client/src/apollo.js` | Маршрутизація операцій на HTTP або WS | Не рендерить UI |
| `client/src/operations.js` | Тексти GraphQL-операцій | Не викликає мережу сам по собі |
| `client/src/App.jsx` | UI, `useQuery` / `useMutation` / `useSubscription` | Не знає про Mongoose |
| `examples/` | Документація запитів для Sandbox/Insomnia | Не виконується автоматично |
| `examples/code-first/` | Навчальний code-first варіант тієї ж API | Не підключений у `server.js` за замовчуванням |
| `docker-compose.yml` | Підняття MongoDB | Не запускає Node/React |

---

## 4. Механіка шарів

### 4.1. Конфіг і підключення до БД

1. `dotenv` читає `config.env`.
2. У `server.js` рядок `DATABASE` проходить `.replace('<PASSWORD>', DATABASE_PASSWORD)` — зручно для MongoDB Atlas.
3. `mongoose.connect(DB)` відкриває з’єднання перед стартом GraphQL.

Локально (Docker):

```env
DATABASE=mongodb://127.0.0.1:27017/car-rental
DATABASE_PASSWORD=
```

Atlas:

```env
DATABASE=mongodb+srv://USERNAME:<PASSWORD>@CLUSTER.mongodb.net/car-rental?retryWrites=true&w=majority
DATABASE_PASSWORD=your_atlas_password
```

### 4.2. Mongoose models

Моделі — **єдине джерело правди** про те, що лежить у колекціях:

- обов’язкові поля (`required`)
- унікальність (`email`)
- `ref` на інші моделі (`owner`, `user`, `car`)

Вони **не** будують GraphQL-дерево самі — це робить наступний шар.

### 4.3. `graphql-compose` + `graphql-compose-mongoose`

У `schema/index.js`:

```js
const UserTC = composeMongoose(User, { name: 'User' });
```

З моделі з’являються:

- GraphQL Object Type (`User`, `Car`, `Rental`)
- Input-типи для create (`CreateOneUserInput`, …)
- Готові resolvers: `findMany`, `createOne`, `removeById`, …

Далі ці «цеглинки» збираються в Query / Mutation / Subscription.

### 4.4. Relations — навіщо і як працюють

У документі Car є лише `owner: ObjectId`. Клієнт хоче `owner { name email }`.

`addRelation` додає поле, яке:

1. бере ID з батьківського об’єкта (`source.owner`);
2. викликає resolver іншої моделі (`UserTC.findById` / `findMany`);
3. повертає вже повний об’єкт.

Приклад логіки:

| Relation | Звідки бере ID | Що запитує в БД |
|----------|----------------|-----------------|
| `User.cars` | `user._id` | `Car.find({ owner: userId })` |
| `User.rentals` | `user._id` | `Rental.find({ user: userId })` |
| `Car.owner` | `car.owner` | `User.findById(ownerId)` |
| `Car.rentals` | `car._id` | `Rental.find({ car: carId })` |
| `Rental.user` | `rental.user` | `User.findById(userId)` |
| `Rental.car` | `rental.car` | `Car.findById(carId)` |

GraphQL виконує лише ті поля, які клієнт попросив у запиті — зайві joins не робляться.

### 4.5. Apollo Server + Express + WebSocket

`server.js` збирає runtime:

1. HTTP-сервер (Express) — для Query/Mutation.
2. `WebSocketServer` на тому ж path `/graphql` — для Subscription (`graphql-ws`).
3. Плагін drain — коректне закриття WS при shutdown.
4. CORS дозволяє origin React (`localhost:3000`).

---

## 5. Потік даних: Query

Приклад: «усі юзери з їхніми авто і орендами цих авто».

```mermaid
sequenceDiagram
  participant UI as React useQuery
  participant HTTP as HTTP /graphql
  participant R as users resolver findMany
  participant Rel as relation resolvers
  participant DB as MongoDB

  UI->>HTTP: query { users { name cars { brand } } }
  HTTP->>R: resolve users
  R->>DB: User.find()
  DB-->>R: [User...]
  R-->>Rel: для кожного user, якщо поле cars
  Rel->>DB: Car.find({ owner: userId })
  DB-->>Rel: [Car...]
  Rel-->>HTTP: зібране дерево
  HTTP-->>UI: JSON data.users
```

**Відповідальність по кроках:**

1. `operations.js` / `examples` — текст запиту.
2. Apollo Client — HTTP POST.
3. Query field `users` — список з БД.
4. Relations — вкладені поля за потреби.
5. UI — відображення.

---

## 6. Потік даних: Mutation

Приклад: `carCreate`.

```mermaid
sequenceDiagram
  participant UI as React useMutation
  participant HTTP as HTTP /graphql
  participant M as carCreate createOne
  participant DB as MongoDB

  UI->>HTTP: mutation carCreate(record: {...})
  HTTP->>M: resolve
  M->>DB: Car.create(...)
  DB-->>M: saved document
  M-->>HTTP: { recordId, record }
  HTTP-->>UI: data.carCreate
  UI->>UI: refetch queries / оновлення списків
```

| Mutation | Resolver compose | Побічний ефект |
|----------|------------------|----------------|
| `userCreate` | `createOne` | — |
| `carCreate` | `createOne` | — |
| `rentalCreate` | `createOne` + `wrapResolve` | `pubsub.publish(RENTAL_CREATED, id)` |
| `rentalDelete` | `removeById` | — |

`createOne` очікує аргумент `record` і повертає `{ recordId, record { … } }` — це контракт graphql-compose (див. `examples/mutations.graphql`).

---

## 7. Потік даних: Subscription

Мета: коли хтось створює оренду, **усі підписані клієнти** одразу отримують новий `Rental` (з можливістю nested fields).

```mermaid
sequenceDiagram
  participant A as Клієнт A (mutation)
  participant S as Apollo Server
  participant P as pubsub
  participant DB as MongoDB
  participant B as Клієнт B (subscription WS)

  B->>S: subscription { rentalCreated { ... } }
  S->>P: asyncIterableIterator(RENTAL_CREATED)
  Note over B,S: WebSocket тримається відкритим

  A->>S: mutation rentalCreate(...)
  S->>DB: insert Rental
  S->>P: publish(RENTAL_CREATED, rentalId)
  P-->>S: event для підписників
  S->>DB: Rental.findById(id)  %% resolve підписки
  S-->>B: rentalCreated { user {…} car {…} }
  S-->>A: звичайна відповідь mutation
```

**Чому publish лише `_id`, а не весь документ?**

1. Mutation публікує `payload.record._id`.
2. У subscription `resolve` робить `Rental.findById(...)`.
3. Далі відпрацьовують **ті самі relations**, що й у Query — вкладеність у payload підписки працює стабільно.

`pubsub.js` — in-memory шина (достатньо для одного процесу Node; для кількох інстансів потрібен Redis тощо).

На клієнті `App.jsx`:

- `useSubscription(RENTAL_CREATED)` — live-стрічка;
- після події — `refetch` списків users/cars/rentals.

---

## 8. GraphQL API surface

### Queries

| Поле | Опис |
|------|------|
| `users` | усі користувачі |
| `cars` | усі авто |
| `rentals` | усі оренди |

### Mutations

| Поле | Опис |
|------|------|
| `userCreate(record:)` | створити користувача |
| `carCreate(record:)` | створити авто (потрібен `owner`) |
| `rentalCreate(record:)` | створити оренду + подія `rentalCreated` |
| `rentalDelete(_id:)` | видалити оренду |

### Subscription

| Поле | Опис |
|------|------|
| `rentalCreated` | новий Rental у реальному часі |

Готові приклади: [`examples/queries.graphql`](./examples/queries.graphql), [`examples/mutations.graphql`](./examples/mutations.graphql), [`examples/subscription.graphql`](./examples/subscription.graphql).

---

## 9. Запуск

### 1. База даних і конфіг

```bash
copy config.env.example config.env
# за потреби відредагуй DATABASE / PORT у config.env

docker compose up -d
```
Корисне:

```bash
docker compose ps
docker compose logs -f mongo
docker compose down
```

### 2. Сервер

```bash
npm install
npm start
# або: npm run dev   (node --watch)
```

- GraphQL HTTP: `http://localhost:4000/graphql`
- Subscriptions WS: `ws://localhost:4000/graphql`

Якщо порт `4000` зайнятий — змініть `PORT` у `config.env` і URL у `client/src/apollo.js`.

### 3. React-клієнт

```bash
npm run client:install
npm run client
```

Відкрийте `http://localhost:3000`.

### 4. Типовий сценарій у UI

1. `userCreate` — створити власника / орендаря.
2. `carCreate` — прив’язати авто до owner.
3. `rentalCreate` — створити оренду → з’явиться в live (`rentalCreated`) і в списку.
4. `rentalDelete` — видалити оренду.

### 5. Smoke-скрипти (сервер уже запущений)

```bash
node scripts/smoke-test.js
node scripts/subscription-test.js
```

---

## 10. Стек

| Шар | Технології | Роль |
|-----|------------|------|
| БД | MongoDB 7, Mongoose | зберігання документів |
| API | Apollo Server 4, Express, `graphql-ws` | HTTP + WebSocket GraphQL |
| Schema | `graphql-compose`, `graphql-compose-mongoose` | типи, CRUD resolvers, relations |
| Realtime | `graphql-subscriptions` PubSub | подія після `rentalCreate` |
| UI | React 18, Vite, Apollo Client | запити, мутації, підписка |

---

## Коротко: карта відповідальності

```mermaid
flowchart LR
  subgraph Persist["Persist"]
    M[models] --> DB[(MongoDB)]
  end
  subgraph API["API contract"]
    SC[schema/index.js]
    PS[pubsub.js]
  end
  subgraph Runtime["Runtime"]
    SV[server.js]
  end
  subgraph UI["UI"]
    AP[apollo.js]
    APP[App.jsx]
  end

  M --> SC
  PS --> SC
  SC --> SV
  SV <--> AP
  AP --> APP
```

| Питання | Відповідь у цьому проєкті |
|---------|---------------------------|
| Як виглядають дані в БД? | `models/*` |
| Який GraphQL-контракт? | `schema/index.js` + `examples/` |
| Як підняти HTTP/WS? | `server.js` |
| Як пушити realtime? | `pubsub.js` + `rentalCreate` wrap + Subscription field |
| Як клієнт ходить в API? | `client/src/apollo.js` + `operations.js` |
| Де UX? | `client/src/App.jsx` |

---

## 11. Альтернатива: Code-first

Основна схема — **compose-first** (`schema/index.js`: `composeMongoose` + `addRelation`).

Окремо додано повний **code-first** приклад тієї ж моделі (типи через `GraphQLObjectType`, resolvers вручну) — **не замість**, а для порівняння підходів:

- пояснення: [`examples/code-first/README.md`](./examples/code-first/README.md)
- схема: [`examples/code-first/schema.js`](./examples/code-first/schema.js)
- операції: [`examples/code-first/operations.graphql`](./examples/code-first/operations.graphql)

```mermaid
flowchart TB
  Models[models/*]
  Models --> Compose[schema/index.js<br/>compose-first — MAIN]
  Models --> CodeFirst[examples/code-first/schema.js<br/>code-first — EXAMPLE]
  Compose --> Server[server.js]
  CodeFirst -.опційно swap.-> Server
```

Щоб тимчасово підняти API на code-first схемі, у `server.js` замініть імпорт:

```js
// const schema = require('./schema');
const schema = require('./examples/code-first/schema');
```
