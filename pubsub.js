const { PubSub } = require('graphql-subscriptions');

const pubsub = new PubSub();

const RENTAL_CREATED = 'RENTAL_CREATED';

module.exports = {
  pubsub,
  RENTAL_CREATED,
};
