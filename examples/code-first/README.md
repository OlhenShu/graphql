# Code-first підхід (додатковий приклад)

Це **альтернативна** реалізація тієї ж GraphQL-схеми (User / Car / Rental), написана в стилі **code-first**.  
Основний робочий шлях проєкту лишається **`schema/index.js`** на `graphql-compose-mongoose` — цей каталог його **не замінює**.

Файл: [`schema.js`](./schema.js).

---

## Що таке code-first

| Підхід | Ідея | У цьому репо |
|--------|------|--------------|
| **Model / compose-first** (основний) | GraphQL-типи й CRUD генеруються з Mongoose через `composeMongoose` + `addRelation` | `schema/index.js` |
| **Code-first** (цей приклад) | Типи й resolvers вручну описуються в JS (`GraphQLObjectType`, `GraphQLSchema`) | `examples/code-first/schema.js` |
| **Schema-first** (не реалізовано окремо) | Спочатку SDL (`.graphql`), потім map resolvers | — |

```mermaid
flowchart LR
  subgraph Compose["Основний: compose-first"]
    M1[Mongoose models] --> C[composeMongoose]
    C --> R[addRelation]
    R --> S1[buildSchema]
  end

  subgraph CodeFirst["Приклад: code-first"]
    T[GraphQLObjectType у JS] --> Res[resolve: Model.find / create]
    Res --> S2[new GraphQLSchema]
  end

  M1 -. ті самі models .-> Res
```

У **code-first** схема «народжується» з коду: немає `type User { ... }` у SDL і немає автогенерації з mongoose. Кожне поле й кожен nested resolve пишеться явно.

---

## Що спільного з основною схемою

- Ті самі Mongoose-моделі (`models/User|Car|Rental`)
- Той самий `pubsub` і канал `RENTAL_CREATED`
- Ті самі імена операцій: `users`, `cars`, `rentals`, `userCreate`, `carCreate`, `rentalCreate`, `rentalDelete`, `rentalCreated`
- Nested drilling через field resolvers (`user.cars`, `rental.car.owner`, …)
- Mutation `rentalCreate` публікує подію; subscription знову читає документ з БД

---

## Чим відрізняється

| Аспект | compose (`schema/index.js`) | code-first (`examples/code-first/schema.js`) |
|--------|-----------------------------|-----------------------------------------------|
| Звідки типи | з Mongoose schema | `new GraphQLObjectType({ fields })` |
| CRUD | `mongooseResolvers.createOne()` тощо | ручний `User.create` / `find` / `findByIdAndDelete` |
| Relations | `addRelation` + prepareArgs | `resolve: (parent) => Model.findById(...)` |
| Input-імена | `CreateOneUserInput` (генерує compose) | `UserCreateInput` (задаємо самі) |
| Обсяг коду | коротше для CRUD | довше, але все явно видно |
| Контроль | менше boilerplate, більше «магії» бібліотеки | повний контроль над кожним полем |

Клієнтські операції з `CreateOneUserInput` / `MongoID` розраховані на compose. Для code-first прикладів у Sandbox використовуйте input-імена з цього файлу (`UserCreateInput`, `CarCreateInput`, …) або підлаштуйте клієнт.

---

## Механіка на прикладі поля

**Compose:**

```js
UserTC.addRelation('cars', {
  resolver: () => CarTC.mongooseResolvers.findMany(),
  prepareArgs: { filter: (source) => ({ owner: source._id }) },
});
```

**Code-first (еквівалент):**

```js
cars: {
  type: new GraphQLList(CarType),
  resolve: (user) => Car.find({ owner: user._id }),
},
```

Обидва варіанти дають запит:

```graphql
query {
  users {
    name
    cars { brand model }
  }
}
```

---

## Як підключити замість compose (опційно)

У `server.js` тимчасово:

```js
// const schema = require('./schema');
const schema = require('./examples/code-first/schema');
```

Потрібна залежність `graphql-scalars` (для `GraphQLDateTime`) — див. нижче. Решту стеку (Express, Apollo, WS, React) не чіпаємо.

Перевірка, що модуль збирається:

```bash
node -e "require('./examples/code-first/schema'); console.log('code-first schema ok')"
```

---

## Коли який підхід обирати

- **compose-first** — швидкий CRUD поверх існуючих Mongoose-моделей, мало ручної роботи (як у домашньому завданні / демо).
- **code-first** — коли потрібна точна форма API, кастомна логіка в кожному полі, або команда вже мислить типами в коді (TypeGraphQL / Pothos / NestJS code-first — той самий принцип, інші бібліотеки).
- **schema-first** — коли контракт API спочатку узгоджують як SDL (федерація, багато клієнтів, codegen з `.graphql`).
