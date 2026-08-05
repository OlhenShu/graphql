import { useState } from 'react';
import { useQuery, useMutation, useSubscription } from '@apollo/client';
import {
  USERS,
  CARS,
  RENTALS,
  USER_CREATE,
  CAR_CREATE,
  RENTAL_CREATE,
  RENTAL_DELETE,
  RENTAL_CREATED,
} from './operations';

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString();
}

export default function App() {
  const { data: usersData, refetch: refetchUsers } = useQuery(USERS);
  const { data: carsData, refetch: refetchCars } = useQuery(CARS);
  const { data: rentalsData, refetch: refetchRentals } = useQuery(RENTALS);

  const [liveRentals, setLiveRentals] = useState([]);

  useSubscription(RENTAL_CREATED, {
    onData: ({ data }) => {
      const rental = data.data?.rentalCreated;
      if (rental) {
        setLiveRentals((prev) => [rental, ...prev]);
        refetchRentals();
        refetchCars();
        refetchUsers();
      }
    },
  });

  const [userCreate] = useMutation(USER_CREATE, {
    onCompleted: () => refetchUsers(),
  });
  const [carCreate] = useMutation(CAR_CREATE, {
    onCompleted: () => {
      refetchCars();
      refetchUsers();
    },
  });
  const [rentalCreate] = useMutation(RENTAL_CREATE);
  const [rentalDelete] = useMutation(RENTAL_DELETE, {
    onCompleted: () => {
      refetchRentals();
      refetchCars();
      refetchUsers();
    },
  });

  const [userForm, setUserForm] = useState({ name: '', email: '' });
  const [carForm, setCarForm] = useState({
    brand: '',
    model: '',
    year: new Date().getFullYear(),
    owner: '',
  });
  const [rentalForm, setRentalForm] = useState({
    from: '',
    to: '',
    user: '',
    car: '',
  });
  const [error, setError] = useState('');

  async function handleUserCreate(e) {
    e.preventDefault();
    setError('');
    try {
      await userCreate({ variables: { record: userForm } });
      setUserForm({ name: '', email: '' });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCarCreate(e) {
    e.preventDefault();
    setError('');
    try {
      await carCreate({
        variables: {
          record: {
            brand: carForm.brand,
            model: carForm.model,
            year: Number(carForm.year),
            owner: carForm.owner,
          },
        },
      });
      setCarForm({
        brand: '',
        model: '',
        year: new Date().getFullYear(),
        owner: '',
      });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRentalCreate(e) {
    e.preventDefault();
    setError('');
    try {
      await rentalCreate({
        variables: {
          record: {
            from: new Date(rentalForm.from).toISOString(),
            to: new Date(rentalForm.to).toISOString(),
            user: rentalForm.user,
            car: rentalForm.car,
          },
        },
      });
      setRentalForm({ from: '', to: '', user: '', car: '' });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRentalDelete(id) {
    setError('');
    try {
      await rentalDelete({ variables: { _id: id } });
    } catch (err) {
      setError(err.message);
    }
  }

  const users = usersData?.users ?? [];
  const cars = carsData?.cars ?? [];
  const rentals = rentalsData?.rentals ?? [];

  return (
    <div className="page">
      <header className="hero">
        <p className="eyebrow">GraphQL · Mongoose · Subscriptions</p>
        <h1>Car Rental API</h1>
        <p className="lede">
          Create users and cars, book rentals, and watch <code>rentalCreated</code> push
          updates in real time.
        </p>
      </header>

      {error && <div className="banner error">{error}</div>}

      <section className="grid">
        <form className="panel" onSubmit={handleUserCreate}>
          <h2>userCreate</h2>
          <label>
            Name
            <input
              value={userForm.name}
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
              required
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              required
            />
          </label>
          <button type="submit">Create user</button>
        </form>

        <form className="panel" onSubmit={handleCarCreate}>
          <h2>carCreate</h2>
          <label>
            Brand
            <input
              value={carForm.brand}
              onChange={(e) => setCarForm({ ...carForm, brand: e.target.value })}
              required
            />
          </label>
          <label>
            Model
            <input
              value={carForm.model}
              onChange={(e) => setCarForm({ ...carForm, model: e.target.value })}
              required
            />
          </label>
          <label>
            Year
            <input
              type="number"
              value={carForm.year}
              onChange={(e) => setCarForm({ ...carForm, year: e.target.value })}
              required
            />
          </label>
          <label>
            Owner
            <select
              value={carForm.owner}
              onChange={(e) => setCarForm({ ...carForm, owner: e.target.value })}
              required
            >
              <option value="">Select user</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Create car</button>
        </form>

        <form className="panel" onSubmit={handleRentalCreate}>
          <h2>rentalCreate</h2>
          <label>
            From
            <input
              type="datetime-local"
              value={rentalForm.from}
              onChange={(e) => setRentalForm({ ...rentalForm, from: e.target.value })}
              required
            />
          </label>
          <label>
            To
            <input
              type="datetime-local"
              value={rentalForm.to}
              onChange={(e) => setRentalForm({ ...rentalForm, to: e.target.value })}
              required
            />
          </label>
          <label>
            Renter
            <select
              value={rentalForm.user}
              onChange={(e) => setRentalForm({ ...rentalForm, user: e.target.value })}
              required
            >
              <option value="">Select user</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Car
            <select
              value={rentalForm.car}
              onChange={(e) => setRentalForm({ ...rentalForm, car: e.target.value })}
              required
            >
              <option value="">Select car</option>
              {cars.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.brand} {c.model} ({c.owner?.name})
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Create rental</button>
        </form>
      </section>

      <section className="panel live">
        <h2>rentalCreated (live)</h2>
        {liveRentals.length === 0 ? (
          <p className="muted">Waiting for new rentals…</p>
        ) : (
          <ul>
            {liveRentals.map((r) => (
              <li key={r._id}>
                <strong>
                  {r.car?.brand} {r.car?.model}
                </strong>{' '}
                → {r.user?.name} ({formatDate(r.from)} – {formatDate(r.to)})
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="columns">
        <div className="panel">
          <h2>users</h2>
          <ul>
            {users.map((u) => (
              <li key={u._id}>
                <strong>{u.name}</strong> · {u.email}
                <div className="meta">
                  owns {u.cars?.length ?? 0} cars · {u.rentals?.length ?? 0} rentals
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel">
          <h2>cars</h2>
          <ul>
            {cars.map((c) => (
              <li key={c._id}>
                <strong>
                  {c.brand} {c.model}
                </strong>{' '}
                ({c.year})
                <div className="meta">owner: {c.owner?.name}</div>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel">
          <h2>rentals</h2>
          <ul>
            {rentals.map((r) => (
              <li key={r._id}>
                <strong>
                  {r.car?.brand} {r.car?.model}
                </strong>{' '}
                → {r.user?.name}
                <div className="meta">
                  {formatDate(r.from)} – {formatDate(r.to)}
                </div>
                <button
                  type="button"
                  className="danger"
                  onClick={() => handleRentalDelete(r._id)}
                >
                  rentalDelete
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
