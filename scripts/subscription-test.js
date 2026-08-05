const { createClient } = require('graphql-ws');
const WebSocket = require('ws');

const url = 'ws://localhost:4000/graphql';
const http = 'http://localhost:4000/graphql';

async function gql(query, variables) {
  const res = await fetch(http, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(json.errors[0].message);
  return json.data;
}

(async () => {
  const client = createClient({ url, webSocketImpl: WebSocket });

  const got = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('subscription timeout')), 8000);
    client.subscribe(
      {
        query: `subscription {
          rentalCreated {
            _id
            from
            user { name cars { brand } }
            car { brand owner { name } }
          }
        }`,
      },
      {
        next: (result) => {
          clearTimeout(timer);
          resolve(result.data);
        },
        error: reject,
        complete: () => {},
      }
    );
  });

  // wait briefly for subscription to connect
  await new Promise((r) => setTimeout(r, 500));

  const users = await gql('{ users { _id } }');
  const cars = await gql('{ cars { _id } }');
  const uid = users.users[0]._id;
  const cid = cars.cars[0]._id;

  await gql(
    `mutation($record: CreateOneRentalInput!) {
      rentalCreate(record: $record) { recordId }
    }`,
    {
      record: {
        from: '2026-09-01T10:00:00.000Z',
        to: '2026-09-05T10:00:00.000Z',
        user: uid,
        car: cid,
      },
    }
  );

  const payload = await got;
  console.log(JSON.stringify(payload, null, 2));
  console.log('SUBSCRIPTION OK');
  client.dispose();
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
