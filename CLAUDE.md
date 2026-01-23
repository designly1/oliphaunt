# Oliphaunt - PostgreSQL Database Manager

A web-based PostgreSQL database management tool built with Next.js 16.

## Purpose

DBM provides a user-friendly interface for managing PostgreSQL databases. Users can create/delete databases, browse tables, and import/export data.

---

## Current Architecture

### Tech Stack
- **Framework**: Next.js 16.1 (App Router, Turbopack)
- **UI**: Fluent UI React Components + react-icons
- **Code Editor**: Monaco Editor (@monaco-editor/react) for JSON/text editing
- **Auth**: JWT (jose) + Argon2 password hashing
- **Local DB**: SQLite (better-sqlite3) for user management + connection storage
- **PostgreSQL Client**: pg (node-postgres)
- **Encryption**: libsodium-wrappers for credential encryption
- **Runtime**: Node.js 22

### Project Structure
```
src/
├── app/
│   ├── api/
│   │   ├── auth/
│   │   │   ├── login/route.ts        # POST - authenticate user
│   │   │   ├── logout/route.ts       # POST - clear auth cookie
│   │   │   └── account/route.ts      # GET/PUT - user account management
│   │   ├── dashboard/
│   │   │   ├── stats/route.ts        # GET - dashboard statistics
│   │   │   └── databases/route.ts    # GET - all databases across connections
│   │   ├── users/route.ts            # GET/PUT/DELETE - PostgreSQL user management
│   │   └── connections/
│   │       ├── route.ts              # GET/POST - list/create connections
│   │       └── [id]/
│   │           ├── route.ts          # GET/PUT/DELETE - single connection
│   │           ├── test/route.ts     # POST - test connection
│   │           └── databases/
│   │               ├── route.ts      # GET/POST - list/create databases
│   │               └── [dbname]/
│   │                   ├── route.ts  # GET/PUT/DELETE - single database
│   │                   ├── manage/
│   │                   │   ├── route.ts      # GET tables, POST create dummy table
│   │                   │   └── users/route.ts # GET/DELETE database users
│   │                   └── tables/[table]/
│   │                       ├── route.ts      # GET rows, POST insert, PUT update, DELETE row
│   │                       └── schema/route.ts # GET table schema
│   ├── app/                          # Protected routes (requires auth)
│   │   ├── layout.tsx                # AppBar wrapper
│   │   ├── page.tsx                  # Dashboard (databases grouped by connection)
│   │   ├── account/page.tsx          # Account settings
│   │   ├── logout/page.tsx           # Logout handler
│   │   ├── users/page.tsx            # User Manager (PostgreSQL users across connections)
│   │   └── connections/
│   │       ├── page.tsx              # Connections list
│   │       └── [id]/databases/
│   │           ├── page.tsx          # Database list + selection
│   │           └── [dbname]/
│   │               ├── manage/page.tsx    # Database management (tables, users, info tabs)
│   │               └── tables/[table]/
│   │                   ├── page.tsx       # Browse table data (CRUD)
│   │                   └── schema/page.tsx # View table schema
│   ├── login/page.tsx                # Login form
│   ├── page.tsx                      # Root redirect (auth check)
│   └── loading.tsx                   # Loading spinner
├── components/
│   ├── AppBar.tsx                    # Navigation header with menu + selected DB badge
│   └── loaders/
│       └── PageLoader.tsx            # Full-page loading spinner
├── lib/
│   ├── auth.ts                       # JWT sign/verify, cookie management
│   ├── auth-config.ts                # JWT configuration
│   ├── crypto.ts                     # Encryption/decryption utilities
│   └── db.ts                         # SQLite connection + schema
└── proxy.ts                          # Route protection middleware
```

---

## Authentication Flow

### Login
1. User submits email/password to `POST /api/auth/login`
2. Server validates credentials against SQLite `users` table
3. Password verified with Argon2
4. JWT signed and set as `auth_token` cookie (7 day expiry)
5. Client redirects to `/app`

### Route Protection
- `src/proxy.ts` intercepts requests to `/app/*`
- Validates JWT from cookie
- Clears invalid cookies automatically
- Redirects to `/login` if invalid/missing

### Logout
1. Client navigates to `/app/logout`
2. Page fetches `POST /api/auth/logout`
3. Server clears `auth_token` cookie
4. Client redirects to `/`

### JWT Configuration
- Algorithm: HS256
- Expiry: 7 days
- Cookie: httpOnly, secure (prod), sameSite: lax

---

## Database Schema (SQLite)

### Users Table
```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,  -- Argon2 hashed
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Connections Table
```sql
CREATE TABLE connections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  host TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 5432,
  username TEXT NOT NULL,
  password TEXT NOT NULL,  -- Encrypted with libsodium
  ssl INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

---

## PostgreSQL Connection Flow

### Connections
- Users save PostgreSQL server connections (host, port, username, password, SSL)
- Passwords are encrypted with libsodium before storage
- "Test" button verifies connectivity by connecting to `postgres` database

### Database Selection
- Navigate to a connection's databases list
- Select a database to work with
- Selection stored in `localStorage` as `selectedDb`:
  ```json
  {
    "connectionId": 1,
    "connectionName": "My Server",
    "dbname": "myapp_production"
  }
  ```
- Selected database displayed as badge in AppBar with X to deselect
- Custom event `selectedDbChange` syncs UI across components

### Database Operations
- **List**: Shows all databases on server with owner, encoding, size
- **Create**: Create new database with name (optional: owner, encoding, template)
- **Rename**: Rename database (via ALTER DATABASE)
- **Delete**: Drop database (terminates active connections first)
- System databases (postgres, template0, template1) are protected

---

## Feature Status

### ✅ Phase 1: PostgreSQL Connection (Complete)
- [x] PostgreSQL connection form (host, port, user, password, SSL)
- [x] Store connections in SQLite (encrypted credentials)
- [x] Connection testing/validation
- [x] Multiple saved connections per user

### ✅ Phase 2: Database Management (Complete)
- [x] List all databases on connected server
- [x] Create new database (name, encoding, template)
- [x] Delete database (with confirmation)
- [x] Database size/stats display
- [x] Rename database
- [x] Database selection with localStorage persistence
- [x] Dashboard shows databases grouped by connection with direct "Manage" buttons
- [x] Create dummy table for testing (generates table with sample data)

### ✅ Phase 3: Table Browser (Complete)
- [x] List tables in selected database
- [x] View table schema (columns, types, constraints, indexes, foreign keys)
- [x] Browse table data with pagination (25/50/100/250 rows per page)
- [x] Sort table data (click column header)
- [x] Filter table data (search across text columns)
- [x] Edit rows inline (click edit icon, modify values, save/cancel)
- [x] Delete rows (with confirmation dialog)
- [x] Add new rows (inline form at top of table)
- [x] Monaco editor for text/JSON fields (with JSON validation and auto-format)
- [x] Table stats display (size, row count, indexes size)

### ✅ Phase 4: Import/Export (Complete)
- [x] Export table to CSV
- [x] Export table to JSON
- [x] Export table to SQL (INSERT statements)
- [x] Export database schema (pg_dump)
- [x] Import CSV to table
- [x] Import/Run SQL file (upload or paste)

### ✅ Phase 4.5: User Manager (Complete)
- [x] List PostgreSQL users/roles across all connections
- [x] Display user privileges (superuser, login, createdb, createrole, replication)
- [x] Delete users (with privilege revocation and ownership transfer)
- [x] Change user passwords (ALTER ROLE PASSWORD)
- [x] Search/filter users by name or connection

### 🔲 Phase 5: Query Interface (Future)
- [ ] SQL query editor
- [ ] Query history
- [ ] Saved queries
- [ ] Query results export

---

## Development

```bash
# Install dependencies
pnpm install

# Run dev server
pnpm dev

# Seed database
npx tsx scripts/seed.ts
```

### Environment Variables
```env
JWT_SECRET=your-secret-key
ENCRYPTION_KEY=your-32-byte-key
```

---

## Scripts

| Script | Description |
|--------|-------------|
| `scripts/seed.ts` | Seeds users table (idempotent) |
