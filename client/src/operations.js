import { gql } from '@apollo/client';

export const USERS = gql`
  query Users {
    users {
      _id
      name
      email
      cars {
        _id
        brand
        model
        year
      }
      rentals {
        _id
        from
        to
        car {
          brand
          model
        }
      }
    }
  }
`;

export const CARS = gql`
  query Cars {
    cars {
      _id
      brand
      model
      year
      owner {
        _id
        name
        email
      }
      rentals {
        _id
        from
        to
        user {
          name
        }
      }
    }
  }
`;

export const RENTALS = gql`
  query Rentals {
    rentals {
      _id
      from
      to
      user {
        _id
        name
        email
      }
      car {
        _id
        brand
        model
        year
        owner {
          name
        }
      }
    }
  }
`;

export const USER_CREATE = gql`
  mutation UserCreate($record: CreateOneUserInput!) {
    userCreate(record: $record) {
      recordId
      record {
        _id
        name
        email
      }
    }
  }
`;

export const CAR_CREATE = gql`
  mutation CarCreate($record: CreateOneCarInput!) {
    carCreate(record: $record) {
      recordId
      record {
        _id
        brand
        model
        year
        owner {
          name
        }
      }
    }
  }
`;

export const RENTAL_CREATE = gql`
  mutation RentalCreate($record: CreateOneRentalInput!) {
    rentalCreate(record: $record) {
      recordId
      record {
        _id
        from
        to
        user {
          name
        }
        car {
          brand
          model
        }
      }
    }
  }
`;

export const RENTAL_DELETE = gql`
  mutation RentalDelete($_id: MongoID!) {
    rentalDelete(_id: $_id) {
      recordId
      record {
        _id
      }
    }
  }
`;

export const RENTAL_CREATED = gql`
  subscription RentalCreated {
    rentalCreated {
      _id
      from
      to
      user {
        _id
        name
        email
        cars {
          brand
          model
        }
      }
      car {
        _id
        brand
        model
        year
        owner {
          name
        }
      }
    }
  }
`;
