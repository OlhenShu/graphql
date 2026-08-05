const url = 'http://localhost:4000/graphql';

async function gql(query, variables) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) {
    console.error(JSON.stringify(json.errors, null, 2));
    throw new Error(json.errors[0].message);
  }
  return json.data;
}

(async () => {
  const users = await gql('{ users { _id name email } }');
  const uid = users.users[0]._id;
  console.log('user', uid);

  const car = await gql(
    `mutation($record: CreateOneCarInput!) {
      carCreate(record: $record) {
        recordId
        record { _id brand model owner { name } }
      }
    }`,
    { record: { brand: 'Toyota', model: 'Corolla', year: 2022, owner: uid } }
  );
  console.log('car', JSON.stringify(car, null, 2));
  const cid = car.carCreate.recordId;

  const rental = await gql(
    `mutation($record: CreateOneRentalInput!) {
      rentalCreate(record: $record) {
        recordId
        record {
          _id
          from
          to
          user { name cars { brand } }
          car { brand owner { name } }
        }
      }
    }`,
    {
      record: {
        from: '2026-08-10T10:00:00.000Z',
        to: '2026-08-15T10:00:00.000Z',
        user: uid,
        car: cid,
      },
    }
  );
  console.log('rental', JSON.stringify(rental, null, 2));

  const nested = await gql(`{
    users {
      name
      cars {
        brand
        rentals {
          from
          user { name }
          car { owner { name } }
        }
      }
    }
  }`);
  console.log('nested', JSON.stringify(nested, null, 2));

  const rid = rental.rentalCreate.recordId;
  const del = await gql(
    `mutation($_id: MongoID!) {
      rentalDelete(_id: $_id) { recordId record { _id } }
    }`,
    { _id: rid }
  );
  console.log('delete', JSON.stringify(del, null, 2));
  console.log('OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
