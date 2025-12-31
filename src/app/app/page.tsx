"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect } from "react";
import { Link } from "nextjs13-progress";
import { useRouter } from "nextjs13-progress";
import {
  Card,
  Title3,
  Title2,
  Caption1,
  Body1,
  tokens,
  Spinner,
  Button,
} from "@fluentui/react-components";
import {
  HiOutlineServer,
  HiOutlineDatabase,
  HiOutlineUsers,
  HiOutlineArrowRight,
} from "react-icons/hi";

interface DashboardStats {
  connections: number;
  databases: number;
}

interface Connection {
  id: number;
  name: string;
  host: string;
  port: number;
  username: string;
  ssl: number;
}

interface DatabaseWithConnection {
  name: string;
  owner: string;
  encoding: string;
  size: string;
  connectionId: number;
  connectionName: string;
}

export default function Dashboard() {
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [databases, setDatabases] = useState<DatabaseWithConnection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [statsRes, connectionsRes, databasesRes] = await Promise.all([
        fetch("/api/dashboard/stats"),
        fetch("/api/connections"),
        fetch("/api/dashboard/databases"),
      ]);

      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }

      if (connectionsRes.ok) {
        const connectionsData = await connectionsRes.json();
        setConnections(connectionsData.connections || []);
      }

      if (databasesRes.ok) {
        const databasesData = await databasesRes.json();
        setDatabases(databasesData.databases || []);
      }
    } catch {
      // Error loading data
    } finally {
      setLoading(false);
    }
  }

  function goToDatabase(connectionId: number, dbname: string) {
    router.push(`/app/connections/${connectionId}/databases/${dbname}/manage`);
  }

  // Group databases by connection
  const databasesByConnection = databases.reduce(
    (acc, db) => {
      if (!acc[db.connectionId]) {
        acc[db.connectionId] = {
          connectionId: db.connectionId,
          connectionName: db.connectionName,
          databases: [],
        };
      }
      acc[db.connectionId].databases.push(db);
      return acc;
    },
    {} as Record<
      number,
      {
        connectionId: number;
        connectionName: string;
        databases: DatabaseWithConnection[];
      }
    >
  );

  // Get connection details for grouping
  const connectionMap = new Map(connections.map((conn) => [conn.id, conn]));

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: tokens.colorNeutralBackground2,
          padding: 32,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Spinner size="large" />
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: tokens.colorNeutralBackground2,
        padding: 32,
      }}
    >
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <div style={{ marginBottom: 24 }}>
          <Title2>Dashboard</Title2>
        </div>

        {/* Stats Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 16,
            marginBottom: 32,
          }}
        >
          <Card style={{ padding: 20 }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
              }}
            >
              <div>
                <Caption1 style={{ color: tokens.colorNeutralForeground3 }}>
                  Connections
                </Caption1>
                <Title3 style={{ display: "block", marginTop: 4 }}>
                  {stats?.connections ?? 0}
                </Title3>
              </div>
              <HiOutlineServer
                size={24}
                style={{ color: tokens.colorBrandForeground1, width: 24 }}
              />
            </div>
          </Card>

          <Card style={{ padding: 20 }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
              }}
            >
              <div>
                <Caption1 style={{ color: tokens.colorNeutralForeground3 }}>
                  Databases
                </Caption1>
                <Title3 style={{ display: "block", marginTop: 4 }}>
                  {stats?.databases ?? 0}
                </Title3>
              </div>
              <HiOutlineDatabase
                size={24}
                style={{ color: tokens.colorBrandForeground1, width: 24 }}
              />
            </div>
          </Card>
        </div>

        {/* Quick Links */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 16,
            marginBottom: 32,
          }}
        >
          <Link
            href="/app/connections"
            style={{ textDecoration: "none", color: "inherit" }}
          >
            <Card
              style={{
                padding: 20,
                cursor: "pointer",
                transition: "all 0.2s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background =
                  tokens.colorNeutralBackground3;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background =
                  tokens.colorNeutralBackground1;
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <HiOutlineServer
                    size={24}
                    style={{ color: tokens.colorBrandForeground1 }}
                  />
                  <div>
                    <Body1
                      style={{
                        fontWeight: 600,
                        display: "block",
                        marginBottom: 4,
                      }}
                    >
                      Manage Connections
                    </Body1>
                    <Caption1
                      style={{
                        color: tokens.colorNeutralForeground3,
                        display: "block",
                      }}
                    >
                      Add, edit, or remove server connections
                    </Caption1>
                  </div>
                </div>
                <HiOutlineArrowRight
                  size={20}
                  style={{ color: tokens.colorNeutralForeground3 }}
                />
              </div>
            </Card>
          </Link>

          <Link
            href="/app/users"
            style={{ textDecoration: "none", color: "inherit" }}
          >
            <Card
              style={{
                padding: 20,
                cursor: "pointer",
                transition: "all 0.2s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background =
                  tokens.colorNeutralBackground3;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background =
                  tokens.colorNeutralBackground1;
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <HiOutlineUsers
                    size={24}
                    style={{ color: tokens.colorBrandForeground1 }}
                  />
                  <div>
                    <Body1
                      style={{
                        fontWeight: 600,
                        display: "block",
                        marginBottom: 4,
                      }}
                    >
                      User Manager
                    </Body1>
                    <Caption1
                      style={{
                        color: tokens.colorNeutralForeground3,
                        display: "block",
                      }}
                    >
                      View PostgreSQL users across connections
                    </Caption1>
                  </div>
                </div>
                <HiOutlineArrowRight
                  size={20}
                  style={{ color: tokens.colorNeutralForeground3 }}
                />
              </div>
            </Card>
          </Link>
        </div>

        {/* Databases List Grouped by Connection */}
        <div>
          <div style={{ marginBottom: 16 }}>
            <Title3>Databases</Title3>
          </div>
          {databases.length === 0 ? (
            <Card style={{ padding: 32, textAlign: "center" }}>
              <Body1 style={{ color: tokens.colorNeutralForeground3 }}>
                No databases found. Create a connection and database to get
                started.
              </Body1>
            </Card>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
              {Object.values(databasesByConnection).map((group) => {
                const conn = connectionMap.get(group.connectionId);
                return (
                  <Card
                    key={group.connectionId}
                    style={{
                      padding: 20,
                      background: tokens.colorNeutralBackground1,
                      border: `1px solid ${tokens.colorNeutralStroke2}`,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        marginBottom: 16,
                      }}
                    >
                      <HiOutlineServer
                        size={20}
                        style={{ color: tokens.colorBrandForeground1 }}
                      />
                      <Title3>{group.connectionName}</Title3>
                      {conn && (
                        <Caption1
                          style={{
                            color: tokens.colorNeutralForeground3,
                            marginLeft: 8,
                          }}
                        >
                          {conn.username}@{conn.host}:{conn.port}
                          {conn.ssl ? " • SSL" : ""}
                        </Caption1>
                      )}
                    </div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fill, minmax(300px, 1fr))",
                        gap: 12,
                      }}
                    >
                      {group.databases.map((db) => (
                        <Card
                          key={`${db.connectionId}-${db.name}`}
                          style={{ padding: 16 }}
                        >
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 12,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 12,
                              }}
                            >
                              <HiOutlineDatabase
                                size={32}
                                style={{ color: tokens.colorBrandForeground1 }}
                              />
                              <div style={{ flex: 1 }}>
                                <Title3 style={{ marginBottom: 4 }}>
                                  {db.name}
                                </Title3>
                                <Caption1
                                  style={{
                                    color: tokens.colorNeutralForeground3,
                                    display: "block",
                                  }}
                                >
                                  Owner: {db.owner} • {db.encoding} • {db.size}
                                </Caption1>
                              </div>
                            </div>
                            <Button
                              appearance="primary"
                              onClick={() =>
                                goToDatabase(db.connectionId, db.name)
                              }
                              style={{ width: "100%" }}
                            >
                              Manage
                            </Button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
