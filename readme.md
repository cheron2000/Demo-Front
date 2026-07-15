# Demo-Front

A full-stack TypeScript monorepo scaffold for building type-safe web applications end to end — from database schema to typed frontend API hooks, with zero manual API client code.

## Tech Stack

- **Backend:** Express 5, Node.js
- **Database:** PostgreSQL with [Drizzle ORM](https://orm.drizzle.team/) (type-safe schema, migrations, and queries)
- **Frontend:** React
- **API layer:** [Orval](https://orval.dev/) — generates fully-typed React Query hooks directly from the backend's OpenAPI schema, so the frontend never hand-writes fetch calls or manually keeps types in sync with the backend

## Why this exists

Most full-stack scaffolds leave a gap between backend and frontend — you write an endpoint, then hand-write a matching fetch call and type on the client, and the two silently drift apart. This monorepo closes that gap: define the schema once in Drizzle, expose it through Express, and Orval auto-generates the client hooks. One source of truth, no manual syncing.

## Project Structure

```
Demo-Front/
├── server/          # Express 5 API, Drizzle schema & migrations
├── client/          # React frontend, Orval-generated hooks
└── ...
```

*(Update the tree above to match your actual folder layout.)*

## Getting Started

### Prerequisites
- Node.js (v18+)
- PostgreSQL instance

### Setup

```bash
# Clone the repo
git clone https://github.com/cheron2000/Demo-Front.git
cd Demo-Front

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env
# add your DATABASE_URL and any other required vars

# Run database migrations
npm run db:migrate

# Generate typed API hooks from the OpenAPI schema
npm run orval

# Start the dev servers
npm run dev
```

## Roadmap

- [ ] Add authentication
- [ ] Add CI pipeline
- [ ] Deploy demo instance

## License

MIT
