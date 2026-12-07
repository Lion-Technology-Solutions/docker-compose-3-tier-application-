# LionTech Finance Corp: three-tier application with Docker Compose

A small online-banking app built for the **LionTech Academy DevOps** class
*Docker Project, part 1: containerize a three-tier application*.

Customers, accounts, deposits, withdrawals and money transfers run across three tiers.
Each tier is in its own container, and Docker Compose starts them all with one command.

```
                 ┌──────────────────────── frontend-net ────────────────────────┐
  Browser ──► :8080  frontend (Nginx)  ──/api──►  backend (Node.js API :5000)
                 └───────────────────────────────────────────┬──────────────────┘
                                                             │  backend-net (internal)
                                                    database (PostgreSQL :5432)
                                                             │
                                                     db-data volume
  Browser ──► :8081  adminer (database web UI) ──────────────┘
```

| Tier | Service | Image | What it does |
|---|---|---|---|
| 1 · Presentation | `frontend` | built from `frontend/` (nginx:1.27-alpine) | Serves the web app and forwards `/api/*` to the backend |
| 2 · Application | `backend` | built from `backend/` (node:20-alpine) | REST API with the banking logic |
| 3 · Data | `database` | `postgres:16-alpine` | Stores customers, accounts and transactions |
| Tool | `adminer` | `adminer:4` | Look inside the database from your browser |

## Project structure

```
.
├── docker-compose.yml        # the four services, two networks and one volume
├── .env.example              # copy to .env for your own passwords and ports
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf            # static site + reverse proxy to the API
│   └── public/               # index.html, styles.css, app.js, LionTech logo
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/                  # server.js, routes.js, db.js
├── database/
│   └── init/                 # 01-schema.sql, 02-seed.sql (run on first start)
├── scripts/smoke-test.sh     # checks that all three tiers work together
└── .github/workflows/        # CI: builds and tests the stack on every push
```

## Step by step

### Step 1: Clone the repository
```bash
git clone https://github.com/Lion-Technology-Solutions/docker-compose-3-tier-application-.git
cd docker-compose-3-tier-application-
```
You need Docker Desktop (Windows/Mac) or Docker Engine with the Compose plugin (Linux).
Check with `docker --version` and `docker compose version`.

### Step 2: Set your environment variables
```bash
cp .env.example .env      # then edit .env and set your own password
```
Compose reads `.env` automatically. Without it, safe defaults are used.

### Step 3: Build the images and start all tiers
```bash
docker compose up -d --build
```
Compose starts the database first, waits for its healthcheck, then the API, then Nginx.

### Step 4: Check that everything is running
```bash
docker compose ps          # every service should say "healthy"
docker compose logs -f backend
```

### Step 5: Use the app
- Banking app: **http://localhost:8080**
- Adminer: **http://localhost:8081** (System: PostgreSQL · Server: `database` · user/password/database from `.env`)
- API directly through Nginx: `curl http://localhost:8080/api/health`

### Step 6: Run the smoke tests
```bash
./scripts/smoke-test.sh
```

### Step 7: Prove the data persists
```bash
docker compose down        # containers removed, the db-data volume stays
docker compose up -d       # your accounts and transfers are still there
docker compose down -v     # removes the volume too: the database starts fresh next time
```

## API reference

| Method | Path | Body |
|---|---|---|
| GET | `/api/health` | |
| GET | `/api/summary` | |
| GET | `/api/accounts` | |
| GET | `/api/accounts/{id or number}` | |
| GET | `/api/accounts/{id or number}/transactions` | |
| POST | `/api/accounts` | `full_name`, `email`, `account_type`, `opening_deposit` |
| POST | `/api/accounts/{id or number}/deposit` | `amount`, `description` |
| POST | `/api/accounts/{id or number}/withdraw` | `amount`, `description` |
| POST | `/api/transfers` | `from_account`, `to_account`, `amount`, `description` |

Example:
```bash
curl -X POST http://localhost:8080/api/transfers \
  -H 'Content-Type: application/json' \
  -d '{"from_account":"LTF-1000-0002","to_account":"LTF-1000-0003","amount":"100"}'
```

## Docker Compose concepts in this project

- **Services**: one container per tier, plus a tool (Adminer).
- **build vs image**: `frontend` and `backend` are built from Dockerfiles; `database` and `adminer` use ready-made images.
- **Networks**: `backend-net` is `internal`, so the database cannot be reached from outside; only the API and Adminer talk to it.
- **Service discovery**: containers reach each other by service name (`database`, `backend`) through Docker's DNS.
- **Volumes**: `db-data` keeps the database; `./database/init` is a bind mount for the startup SQL.
- **Healthchecks + `depends_on: condition: service_healthy`**: tiers start in the right order.
- **Environment variables and `.env`**: configuration and secrets stay out of the code.
- **Restart policy**: `unless-stopped` brings containers back after a crash or reboot.

## Troubleshooting

| Problem | Fix |
|---|---|
| `port is already allocated` | Change `WEB_PORT` or `ADMINER_PORT` in `.env` |
| Changed the SQL files but nothing changed | Init scripts only run on an empty volume: `docker compose down -v` then `up -d` |
| API keeps restarting | `docker compose logs backend`: usually a wrong password in `.env` |
| Page loads but shows "Could not reach the API" | `docker compose ps`: is `backend` healthy? |

---
Built for LionTech Academy · liontechacademy.com
