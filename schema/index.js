const { schemaComposer } = require('graphql-compose');
const { composeMongoose } = require('graphql-compose-mongoose');

const User = require('../models/User');
const Car = require('../models/Car');
const Rental = require('../models/Rental');
const { pubsub, RENTAL_CREATED } = require('../pubsub');

const UserTC = composeMongoose(User, { name: 'User' });
const CarTC = composeMongoose(Car, { name: 'Car' });
const RentalTC = composeMongoose(Rental, { name: 'Rental' });

// Relations — enable nested drilling at any depth
UserTC.addRelation('cars', {
  resolver: () => CarTC.mongooseResolvers.findMany(),
  prepareArgs: {
    filter: (source) => ({ owner: source._id }),
  },
  projection: { _id: true },
});

UserTC.addRelation('rentals', {
  resolver: () => RentalTC.mongooseResolvers.findMany(),
  prepareArgs: {
    filter: (source) => ({ user: source._id }),
  },
  projection: { _id: true },
});

CarTC.addRelation('owner', {
  resolver: () => UserTC.mongooseResolvers.findById(),
  prepareArgs: {
    _id: (source) => source.owner,
  },
  projection: { owner: true },
});

CarTC.addRelation('rentals', {
  resolver: () => RentalTC.mongooseResolvers.findMany(),
  prepareArgs: {
    filter: (source) => ({ car: source._id }),
  },
  projection: { _id: true },
});

RentalTC.addRelation('user', {
  resolver: () => UserTC.mongooseResolvers.findById(),
  prepareArgs: {
    _id: (source) => source.user,
  },
  projection: { user: true },
});

RentalTC.addRelation('car', {
  resolver: () => CarTC.mongooseResolvers.findById(),
  prepareArgs: {
    _id: (source) => source.car,
  },
  projection: { car: true },
});

schemaComposer.Query.addFields({
  users: UserTC.mongooseResolvers.findMany(),
  cars: CarTC.mongooseResolvers.findMany(),
  rentals: RentalTC.mongooseResolvers.findMany(),
});

const rentalCreateResolver = RentalTC.mongooseResolvers.createOne().wrapResolve((next) => async (rp) => {
  const payload = await next(rp);
  if (payload?.record) {
    await pubsub.publish(RENTAL_CREATED, {
      rentalCreated: payload.record._id,
    });
  }
  return payload;
});

schemaComposer.Mutation.addFields({
  userCreate: UserTC.mongooseResolvers.createOne(),
  carCreate: CarTC.mongooseResolvers.createOne(),
  rentalCreate: rentalCreateResolver,
  rentalDelete: RentalTC.mongooseResolvers.removeById(),
});

schemaComposer.Subscription.addFields({
  rentalCreated: {
    type: RentalTC,
    resolve: async (payload) => Rental.findById(payload.rentalCreated),
    subscribe: () => pubsub.asyncIterableIterator([RENTAL_CREATED]),
  },
});

module.exports = schemaComposer.buildSchema();
