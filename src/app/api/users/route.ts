import { NextResponse } from "next/server";
import { Client } from "pg";
import db from "@/lib/db";
import { getAuthPayload } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";

export const dynamic = "force-dynamic";

interface Connection {
  id: number;
  user_id: number;
  name: string;
  host: string;
  port: number;
  username: string;
  password: string;
  ssl: number;
}

interface UserWithConnection {
  name: string;
  superuser: boolean;
  canlogin: boolean;
  createdb: boolean;
  createrole: boolean;
  replication: boolean;
  connectionId: number;
  connectionName: string;
}

async function getClientForConnection(
  connection: Connection,
  database = "postgres"
) {
  let password = "";
  if (connection.password) {
    password = await decrypt(connection.password);
  }

  return new Client({
    host: connection.host,
    port: connection.port,
    database,
    user: connection.username,
    password,
    ssl: connection.ssl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 5000,
  });
}

// GET - List all PostgreSQL users across all connections
export async function GET() {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const connections = db
    .prepare("SELECT * FROM connections WHERE user_id = ? ORDER BY name")
    .all(auth.sub) as Connection[];

  const allUsers: UserWithConnection[] = [];
  const errors: { connectionName: string; error: string }[] = [];

  for (const connection of connections) {
    try {
      const client = await getClientForConnection(connection);
      await client.connect();

      const result = await client.query(`
        SELECT 
          rolname as name,
          rolsuper as superuser,
          rolcanlogin as canlogin,
          rolcreatedb as createdb,
          rolcreaterole as createrole,
          rolreplication as replication
        FROM pg_roles
        WHERE rolcanlogin = true
          AND rolname NOT LIKE 'pg_%'
        ORDER BY rolname
      `);

      await client.end();

      for (const row of result.rows) {
        allUsers.push({
          ...row,
          connectionId: connection.id,
          connectionName: connection.name,
        });
      }
    } catch (error) {
      errors.push({
        connectionName: connection.name,
        error: error instanceof Error ? error.message : "Connection failed",
      });
    }
  }

  return NextResponse.json({ users: allUsers, errors });
}

// DELETE - Delete a PostgreSQL user/role
export async function DELETE(request: Request) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const connectionId = searchParams.get("connectionId");
  const username = searchParams.get("username");

  if (!connectionId || !username) {
    return NextResponse.json(
      { error: "connectionId and username are required" },
      { status: 400 }
    );
  }

  // Prevent deleting critical roles
  if (["postgres", "pg_database_owner"].includes(username)) {
    return NextResponse.json(
      { error: "Cannot delete system user" },
      { status: 400 }
    );
  }

  const connection = db
    .prepare("SELECT * FROM connections WHERE id = ? AND user_id = ?")
    .get(connectionId, auth.sub) as Connection | undefined;

  if (!connection) {
    return NextResponse.json(
      { error: "Connection not found" },
      { status: 404 }
    );
  }

  try {
    const client = await getClientForConnection(connection);
    await client.connect();

    // Check if user exists and is a superuser (prevent deletion)
    const checkResult = await client.query(
      "SELECT rolsuper FROM pg_roles WHERE rolname = $1",
      [username]
    );

    if (checkResult.rows.length === 0) {
      await client.end();
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (checkResult.rows[0].rolsuper) {
      await client.end();
      return NextResponse.json(
        { error: "Cannot delete superuser" },
        { status: 400 }
      );
    }

    // Get list of all databases
    const databasesResult = await client.query(
      "SELECT datname FROM pg_database WHERE datistemplate = false AND datallowconn = true"
    );

    // Close the initial client - we'll connect to each database
    await client.end();

    // For each database, connect and clean up owned objects and privileges
    for (const dbRow of databasesResult.rows) {
      const dbName = dbRow.datname;
      let dbClient: Client | null = null;

      try {
        dbClient = await getClientForConnection(connection, dbName);
        await dbClient.connect();

        // Revoke privileges on this database
        try {
          await dbClient.query(
            `REVOKE ALL PRIVILEGES ON DATABASE "${dbName}" FROM "${username}"`
          );
        } catch {
          // Ignore errors
        }

        // Get all schemas and revoke privileges
        const schemasResult = await dbClient.query(
          "SELECT schema_name FROM information_schema.schemata WHERE schema_name NOT LIKE 'pg_%' AND schema_name != 'information_schema'"
        );

        for (const schema of schemasResult.rows) {
          try {
            await dbClient.query(
              `REVOKE ALL ON SCHEMA "${schema.schema_name}" FROM "${username}"`
            );
            await dbClient.query(
              `REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA "${schema.schema_name}" FROM "${username}"`
            );
            await dbClient.query(
              `REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA "${schema.schema_name}" FROM "${username}"`
            );
            await dbClient.query(
              `REVOKE ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA "${schema.schema_name}" FROM "${username}"`
            );
          } catch {
            // Ignore errors for schemas where user has no privileges
          }
        }

        // Reassign owned objects and drop owned objects in this database
        try {
          await dbClient.query(
            `REASSIGN OWNED BY "${username}" TO "${connection.username}"`
          );
          await dbClient.query(`DROP OWNED BY "${username}"`);
        } catch {
          // Ignore errors if no owned objects
        }

        await dbClient.end();
      } catch {
        // If we can't connect to a database, continue with others
        if (dbClient) {
          try {
            await dbClient.end();
          } catch {
            // Ignore
          }
        }
      }
    }

    // Reconnect to postgres to finish cleanup and drop the role
    const finalClient = await getClientForConnection(connection);
    await finalClient.connect();

    // Remove role from all groups (find groups this role is a member of)
    const membershipsResult = await finalClient.query(
      `SELECT r.rolname 
       FROM pg_roles r 
       JOIN pg_auth_members m ON r.oid = m.roleid 
       WHERE m.member = (SELECT oid FROM pg_roles WHERE rolname = $1)`,
      [username]
    );

    for (const group of membershipsResult.rows) {
      try {
        await finalClient.query(`REVOKE "${group.rolname}" FROM "${username}"`);
      } catch {
        // Ignore errors if revocation fails
      }
    }

    // Also check if this role has any members (is a group role)
    const membersResult = await finalClient.query(
      `SELECT r.rolname 
       FROM pg_roles r 
       JOIN pg_auth_members m ON r.oid = m.member 
       WHERE m.roleid = (SELECT oid FROM pg_roles WHERE rolname = $1)`,
      [username]
    );

    for (const member of membersResult.rows) {
      try {
        await finalClient.query(
          `REVOKE "${username}" FROM "${member.rolname}"`
        );
      } catch {
        // Ignore errors if revocation fails
      }
    }

    // Try to drop the role
    try {
      await finalClient.query(`DROP ROLE "${username}"`);
    } catch (dropError) {
      const dropMessage = dropError instanceof Error ? dropError.message : "";
      // If drop fails due to dependencies, provide helpful error message
      if (
        dropMessage.includes("cannot be dropped") &&
        dropMessage.includes("depend")
      ) {
        await finalClient.end();
        return NextResponse.json(
          {
            error: `Cannot delete user "${username}": ${dropMessage}. Please manually revoke all grants and remove the user from all groups, or drop dependent objects first.`,
          },
          { status: 400 }
        );
      } else {
        // Re-throw if it's a different error
        throw dropError;
      }
    }

    await finalClient.end();

    return NextResponse.json({ success: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete user";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// PUT - Change a PostgreSQL user's password
export async function PUT(request: Request) {
  const auth = await getAuthPayload();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { connectionId: number; username: string; password: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { connectionId, username, password } = body;

  if (!connectionId || !username || !password) {
    return NextResponse.json(
      { error: "connectionId, username, and password are required" },
      { status: 400 }
    );
  }

  // Validate password length
  if (password.length < 1) {
    return NextResponse.json(
      { error: "Password cannot be empty" },
      { status: 400 }
    );
  }

  // Prevent changing password for system roles
  if (username.startsWith("pg_")) {
    return NextResponse.json(
      { error: "Cannot change password for system roles" },
      { status: 400 }
    );
  }

  const connection = db
    .prepare("SELECT * FROM connections WHERE id = ? AND user_id = ?")
    .get(connectionId, auth.sub) as Connection | undefined;

  if (!connection) {
    return NextResponse.json(
      { error: "Connection not found" },
      { status: 404 }
    );
  }

  try {
    const client = await getClientForConnection(connection);
    await client.connect();

    // Check if user exists
    const checkResult = await client.query(
      "SELECT rolname FROM pg_roles WHERE rolname = $1",
      [username]
    );

    if (checkResult.rows.length === 0) {
      await client.end();
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Change the password using ALTER ROLE
    // Note: Role names need to be quoted as identifiers, but password is a string literal
    // We use double quotes for the role name (identifier) and escape single quotes in password
    const escapedPassword = password.replace(/'/g, "''");
    await client.query(`ALTER ROLE "${username}" PASSWORD '${escapedPassword}'`);

    await client.end();

    return NextResponse.json({ success: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to change password";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
