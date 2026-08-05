/**
 * Code-first GraphQL schema (альтернатива до schema/index.js на graphql-compose).
 *
 * Підхід: типи й resolvers описуються в JS через GraphQLObjectType / GraphQLSchema
 * з пакету `graphql` — схема збирається з коду, без SDL-файлів і без composeMongoose.
 *
 * Ті самі моделі, той самий pubsub, той самий API surface (імена операцій).
 * Щоб спробувати замість compose: у server.js
 *   const schema = require('./examples/code-first/schema');
 */

const {
  GraphQLSchema,
  GraphQLObjectType,
  GraphQLInputObjectType,
  GraphQLList,
  GraphQLNonNull,
  GraphQLID,
  GraphQLString,
  GraphQLInt,
} = require('graphql');
const { GraphQLDateTime } = require('graphql-scalars');

const User = require('../../models/User');
const Car = require('../../models/Car');
const Rental = require('../../models/Rental');
const { pubsub, RENTAL_CREATED } = require('../../pubsub');

// ─── Object types (fields as functions → дозволені циклічні посилання) ────────

const UserType = new GraphQLObjectType({
  name: 'User',
  fields: () => ({
    _id: {
      type: new GraphQLNonNull(GraphQLID),
      resolve: (parent) => String(parent._id),
    },
    name: { type: new GraphQLNonNull(GraphQLString) },
    email: { type: new GraphQLNonNull(GraphQLString) },
    cars: {
      type: new GraphQLList(CarType),
      description: 'Авто, якими володіє користувач',
      resolve: (user) => Car.find({ owner: user._id }),
    },
    rentals: {
      type: new GraphQLList(RentalType),
      description: 'Оренди, які зробив користувач',
      resolve: (user) => Rental.find({ user: user._id }),
    },
  }),
});

const CarType = new GraphQLObjectType({
  name: 'Car',
  fields: () => ({
    _id: {
      type: new GraphQLNonNull(GraphQLID),
      resolve: (parent) => String(parent._id),
    },
    brand: { type: new GraphQLNonNull(GraphQLString) },
    model: { type: new GraphQLNonNull(GraphQLString) },
    year: { type: new GraphQLNonNull(GraphQLInt) },
    owner: {
      type: UserType,
      resolve: (car) => User.findById(car.owner),
    },
    rentals: {
      type: new GraphQLList(RentalType),
      resolve: (car) => Rental.find({ car: car._id }),
    },
  }),
});

const RentalType = new GraphQLObjectType({
  name: 'Rental',
  fields: () => ({
    _id: {
      type: new GraphQLNonNull(GraphQLID),
      resolve: (parent) => String(parent._id),
    },
    from: { type: new GraphQLNonNull(GraphQLDateTime) },
    to: { type: new GraphQLNonNull(GraphQLDateTime) },
    user: {
      type: UserType,
      resolve: (rental) => User.findById(rental.user),
    },
    car: {
      type: CarType,
      resolve: (rental) => Car.findById(rental.car),
    },
  }),
});

// ─── Payload types (щоб імена операцій лишались сумісними з compose) ─────────

const UserCreatePayload = new GraphQLObjectType({
  name: 'UserCreatePayload',
  fields: {
    recordId: { type: GraphQLID },
    record: { type: UserType },
  },
});

const CarCreatePayload = new GraphQLObjectType({
  name: 'CarCreatePayload',
  fields: {
    recordId: { type: GraphQLID },
    record: { type: CarType },
  },
});

const RentalCreatePayload = new GraphQLObjectType({
  name: 'RentalCreatePayload',
  fields: {
    recordId: { type: GraphQLID },
    record: { type: RentalType },
  },
});

const RentalDeletePayload = new GraphQLObjectType({
  name: 'RentalDeletePayload',
  fields: {
    recordId: { type: GraphQLID },
    record: { type: RentalType },
  },
});

// ─── Input types ─────────────────────────────────────────────────────────────

const UserCreateInput = new GraphQLInputObjectType({
  name: 'UserCreateInput',
  fields: {
    name: { type: new GraphQLNonNull(GraphQLString) },
    email: { type: new GraphQLNonNull(GraphQLString) },
  },
});

const CarCreateInput = new GraphQLInputObjectType({
  name: 'CarCreateInput',
  fields: {
    brand: { type: new GraphQLNonNull(GraphQLString) },
    model: { type: new GraphQLNonNull(GraphQLString) },
    year: { type: new GraphQLNonNull(GraphQLInt) },
    owner: { type: new GraphQLNonNull(GraphQLID) },
  },
});

const RentalCreateInput = new GraphQLInputObjectType({
  name: 'RentalCreateInput',
  fields: {
    from: { type: new GraphQLNonNull(GraphQLDateTime) },
    to: { type: new GraphQLNonNull(GraphQLDateTime) },
    user: { type: new GraphQLNonNull(GraphQLID) },
    car: { type: new GraphQLNonNull(GraphQLID) },
  },
});

function toPayload(doc) {
  return {
    recordId: String(doc._id),
    record: doc,
  };
}

// ─── Root types ──────────────────────────────────────────────────────────────

const Query = new GraphQLObjectType({
  name: 'Query',
  fields: {
    users: {
      type: new GraphQLList(UserType),
      resolve: () => User.find(),
    },
    cars: {
      type: new GraphQLList(CarType),
      resolve: () => Car.find(),
    },
    rentals: {
      type: new GraphQLList(RentalType),
      resolve: () => Rental.find(),
    },
  },
});

const Mutation = new GraphQLObjectType({
  name: 'Mutation',
  fields: {
    userCreate: {
      type: UserCreatePayload,
      args: {
        record: { type: new GraphQLNonNull(UserCreateInput) },
      },
      resolve: async (_parent, { record }) => {
        const doc = await User.create(record);
        return toPayload(doc);
      },
    },
    carCreate: {
      type: CarCreatePayload,
      args: {
        record: { type: new GraphQLNonNull(CarCreateInput) },
      },
      resolve: async (_parent, { record }) => {
        const doc = await Car.create(record);
        return toPayload(doc);
      },
    },
    rentalCreate: {
      type: RentalCreatePayload,
      args: {
        record: { type: new GraphQLNonNull(RentalCreateInput) },
      },
      resolve: async (_parent, { record }) => {
        const doc = await Rental.create(record);
        await pubsub.publish(RENTAL_CREATED, {
          rentalCreated: doc._id,
        });
        return toPayload(doc);
      },
    },
    rentalDelete: {
      type: RentalDeletePayload,
      args: {
        _id: { type: new GraphQLNonNull(GraphQLID) },
      },
      resolve: async (_parent, { _id }) => {
        const doc = await Rental.findByIdAndDelete(_id);
        if (!doc) return { recordId: null, record: null };
        return toPayload(doc);
      },
    },
  },
});

const Subscription = new GraphQLObjectType({
  name: 'Subscription',
  fields: {
    rentalCreated: {
      type: RentalType,
      subscribe: () => pubsub.asyncIterableIterator([RENTAL_CREATED]),
      resolve: async (payload) => Rental.findById(payload.rentalCreated),
    },
  },
});

module.exports = new GraphQLSchema({
  query: Query,
  mutation: Mutation,
  subscription: Subscription,
});
