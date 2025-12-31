"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect, use, useRef } from "react";
import { useRouter } from "nextjs13-progress";
import { Link } from "nextjs13-progress";
import {
  Card,
  Button,
  Title2,
  Title3,
  Body1,
  Caption1,
  tokens,
  Spinner,
  TabList,
  Tab,
  SelectTabEvent,
  SelectTabData,
  Input,
  Label,
  Dialog,
  DialogSurface,
  DialogTitle,
  DialogBody,
  DialogActions,
  DialogContent,
  Switch,
} from "@fluentui/react-components";
import {
  HiOutlineArrowLeft,
  HiOutlineDatabase,
  HiOutlineTable,
  HiOutlineUser,
  HiOutlineTrash,
  HiOutlinePencil,
  HiOutlineInformationCircle,
  HiOutlineDownload,
  HiOutlineCode,
  HiOutlineUpload,
  HiOutlineDocumentText,
} from "react-icons/hi";
import { useDialog } from "@/hooks/useDialog";
import { useAppStore } from "@/lib/store";
import Editor from "@monaco-editor/react";

interface Table {
  name: string;
  schema: string;
  type: string;
  owner: string;
  rows: number | null;
  size: string;
}

interface DbUser {
  name: string;
  superuser: boolean;
  canlogin: boolean;
  createdb: boolean;
  createrole: boolean;
  replication: boolean;
}

interface DatabaseInfo {
  name: string;
  owner: string;
  encoding: string;
  size: string;
  collation: string;
  ctype: string;
  connection_limit: number;
}

export default function ManagePage({
  params,
}: {
  params: Promise<{ id: string; dbname: string }>;
}) {
  const { id, dbname } = use(params);
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useDialog();
  const activeTab = useAppStore((state) => state.manageTab);
  const setActiveTab = useAppStore((state) => state.setManageTab);
  const [tables, setTables] = useState<Table[]>([]);
  const [users, setUsers] = useState<DbUser[]>([]);
  const [databaseInfo, setDatabaseInfo] = useState<DatabaseInfo | null>(null);
  const [loadingTables, setLoadingTables] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [error, setError] = useState("");
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [infoLoaded, setInfoLoaded] = useState(false);
  const [deletingUser, setDeletingUser] = useState<string | null>(null);
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteUser, setDeleteUser] = useState(false);
  const [userExists, setUserExists] = useState(false);
  const [creatingTable, setCreatingTable] = useState(false);
  const [droppingTable, setDroppingTable] = useState<string | null>(null);
  const [expandedTable, setExpandedTable] = useState<string | null>(null);
  const [expandedUser, setExpandedUser] = useState<string | null>(null);

  // Run SQL dialog state
  const [showSqlDialog, setShowSqlDialog] = useState(false);
  const [sqlContent, setSqlContent] = useState("");
  const [sqlTab, setSqlTab] = useState<string>("paste");
  const [sqlFile, setSqlFile] = useState<File | null>(null);
  const [runningSql, setRunningSql] = useState(false);
  const [sqlResult, setSqlResult] = useState<{
    success: boolean;
    statements: number;
    totalRowsAffected: number;
    error?: string;
  } | null>(null);
  const sqlFileInputRef = useRef<HTMLInputElement | null>(null);

  function handleTabSelect(_: SelectTabEvent, data: SelectTabData) {
    setActiveTab(data.value as string);
    // Close expanded rows when switching tabs
    setExpandedTable(null);
    setExpandedUser(null);
  }

  function handleTableRowClick(tableKey: string, e: React.MouseEvent) {
    // Don't close if clicking on buttons or links
    if (
      (e.target as HTMLElement).closest("button") ||
      (e.target as HTMLElement).closest("a")
    ) {
      return;
    }

    if (expandedTable === tableKey) {
      setExpandedTable(null);
    } else {
      setExpandedTable(tableKey);
    }
  }

  function handleUserRowClick(userName: string, e: React.MouseEvent) {
    // Don't close if clicking on buttons
    if ((e.target as HTMLElement).closest("button")) {
      return;
    }

    if (expandedUser === userName) {
      setExpandedUser(null);
    } else {
      setExpandedUser(userName);
    }
  }

  useEffect(() => {
    async function loadTables() {
      setLoadingTables(true);
      setError("");

      const res = await fetch(
        `/api/connections/${id}/databases/${dbname}/manage`
      );
      if (res.ok) {
        const data = await res.json();
        setTables(data.tables);
      } else {
        const data = await res.json();
        setError(data.error || "Failed to load tables");
      }
      setLoadingTables(false);
    }

    loadTables();
  }, [id, dbname]);

  useEffect(() => {
    async function loadUsers() {
      setLoadingUsers(true);
      setError("");

      const res = await fetch(
        `/api/connections/${id}/databases/${dbname}/manage/users`
      );
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users);
      } else {
        const data = await res.json();
        setError(data.error || "Failed to load users");
      }
      setLoadingUsers(false);
      setUsersLoaded(true);
    }

    if (activeTab === "users" && !usersLoaded && !loadingUsers) {
      loadUsers();
    }
  }, [activeTab, usersLoaded, loadingUsers, id, dbname]);

  useEffect(() => {
    async function loadInfo() {
      setLoadingInfo(true);
      setError("");

      const res = await fetch(`/api/connections/${id}/databases/${dbname}`);
      if (res.ok) {
        const data = await res.json();
        setDatabaseInfo(data.database);
      } else {
        const data = await res.json();
        setError(data.error || "Failed to load database info");
      }
      setLoadingInfo(false);
      setInfoLoaded(true);
    }

    if (activeTab === "info" && !infoLoaded && !loadingInfo) {
      loadInfo();
    }
  }, [activeTab, infoLoaded, loadingInfo, id, dbname]);

  async function handleDeleteUser(username: string) {
    const confirmed = await confirm({
      title: "Delete User",
      message: `Delete user "${username}"? This action cannot be undone.`,
      confirmText: "Delete",
      confirmButtonAppearance: "primary",
      requireInput: "delete",
    });

    if (!confirmed) return;

    setDeletingUser(username);
    const res = await fetch(
      `/api/connections/${id}/databases/${dbname}/manage/users/${encodeURIComponent(
        username
      )}`,
      { method: "DELETE" }
    );

    if (res.ok) {
      setUsers(users.filter((u) => u.name !== username));
    } else {
      const data = await res.json();
      await confirm({
        title: "Error",
        message: data.error || "Failed to delete user",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
    }
    setDeletingUser(null);
  }

  async function handleRename(e: React.FormEvent) {
    e.preventDefault();
    setRenaming(true);
    setRenameError("");

    const res = await fetch(`/api/connections/${id}/databases/${dbname}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newName }),
    });

    if (res.ok) {
      router.push(`/app/connections/${id}/databases/${newName}/manage`);
    } else {
      const data = await res.json();
      setRenameError(data.error || "Failed to rename database");
    }
    setRenaming(false);
  }

  async function checkUserExists() {
    try {
      const res = await fetch(
        `/api/connections/${id}/databases/${dbname}/manage/users`
      );
      if (res.ok) {
        const data = await res.json();
        const userFound = data.users?.some((u: DbUser) => u.name === dbname);
        setUserExists(userFound);
        return userFound;
      }
    } catch {
      // Ignore error
    }
    return false;
  }

  async function handleDeleteClick() {
    await checkUserExists();
    setDeleteUser(false);
    setShowDeleteDialog(true);
  }

  async function handleDelete() {
    setShowDeleteDialog(false);
    setDeleting(true);
    const res = await fetch(`/api/connections/${id}/databases/${dbname}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deleteUser: deleteUser && userExists }),
    });

    if (res.ok) {
      router.push(`/app/connections/${id}/databases`);
    } else {
      const data = await res.json();
      await confirm({
        title: "Error",
        message: data.error || "Failed to delete database",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
      setDeleting(false);
    }
  }

  async function handleCreateDummyTable() {
    setCreatingTable(true);
    setError("");

    const res = await fetch(
      `/api/connections/${id}/databases/${dbname}/manage`,
      { method: "POST" }
    );

    if (res.ok) {
      const data = await res.json();
      // Reload tables
      const tablesRes = await fetch(
        `/api/connections/${id}/databases/${dbname}/manage`
      );
      if (tablesRes.ok) {
        const tablesData = await tablesRes.json();
        setTables(tablesData.tables);
      }
      await confirm({
        title: "Success",
        message: data.message || "Dummy table created successfully",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
    } else {
      const data = await res.json();
      setError(data.error || "Failed to create dummy table");
    }
    setCreatingTable(false);
  }

  async function handleDropTable(tableName: string, tableSchema: string) {
    const fullName =
      tableSchema !== "public" ? `${tableSchema}.${tableName}` : tableName;
    const confirmed = await confirm({
      title: "Drop Table",
      message: `Drop table "${fullName}"? This will permanently delete all data in the table. This action cannot be undone.`,
      confirmText: "Drop",
      confirmButtonAppearance: "primary",
      requireInput: "drop",
    });

    if (!confirmed) return;

    setDroppingTable(fullName);
    const res = await fetch(
      `/api/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
        fullName
      )}`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dropTable: true }),
      }
    );

    if (res.ok) {
      setTables(
        tables.filter(
          (t) => !(t.name === tableName && t.schema === tableSchema)
        )
      );
    } else {
      const data = await res.json();
      await confirm({
        title: "Error",
        message: data.error || "Failed to drop table",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
    }
    setDroppingTable(null);
  }

  function handleExportSchema() {
    const url = `/api/connections/${id}/databases/${dbname}/export?format=schema`;
    window.open(url, "_blank");
  }

  function openSqlDialog() {
    setShowSqlDialog(true);
    setSqlContent("");
    setSqlTab("paste");
    setSqlFile(null);
    setSqlResult(null);
  }

  function handleSqlTabSelect(_: SelectTabEvent, data: SelectTabData) {
    setSqlTab(data.value as string);
  }

  function handleSqlFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      setSqlFile(file);
      
      // Only read first 100KB for preview to avoid memory issues with large files
      const previewSize = Math.min(file.size, 100 * 1024);
      const blob = file.slice(0, previewSize);
      
      const reader = new FileReader();
      reader.onload = (evt) => {
        let content = evt.target?.result as string;
        if (file.size > previewSize) {
          content += `\n\n-- ... (${((file.size - previewSize) / 1024).toFixed(0)} KB more not shown in preview) ...`;
        }
        setSqlContent(content);
      };
      reader.readAsText(blob);
    }
  }

  async function handleRunSql() {
    // Check if we have content to execute
    const hasFile = sqlFile !== null;
    const hasContent = sqlContent.trim().length > 0;
    
    if (!hasFile && !hasContent) {
      await confirm({
        title: "Error",
        message: "No SQL to execute",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
      return;
    }

    setRunningSql(true);
    setSqlResult(null);

    try {
      let res: Response;
      
      // For file uploads, use FormData to avoid memory issues with large files
      if (hasFile && sqlFile) {
        const formData = new FormData();
        formData.append("file", sqlFile);
        
        res = await fetch(
          `/api/connections/${id}/databases/${dbname}/import`,
          {
            method: "POST",
            body: formData,
          }
        );
      } else {
        // For pasted SQL, send as JSON
        res = await fetch(
          `/api/connections/${id}/databases/${dbname}/import`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sql: sqlContent }),
          }
        );
      }

      const result = await res.json();

      if (res.ok) {
        setSqlResult({
          success: true,
          statements: result.statements,
          totalRowsAffected: result.totalRowsAffected,
        });
        // Reload tables in case schema changed
        const tablesRes = await fetch(
          `/api/connections/${id}/databases/${dbname}/manage`
        );
        if (tablesRes.ok) {
          const tablesData = await tablesRes.json();
          setTables(tablesData.tables);
        }
      } else {
        setSqlResult({
          success: false,
          statements: 0,
          totalRowsAffected: 0,
          error: result.error,
        });
      }
    } catch (error) {
      setSqlResult({
        success: false,
        statements: 0,
        totalRowsAffected: 0,
        error: error instanceof Error ? error.message : "Failed to execute SQL",
      });
    }

    setRunningSql(false);
  }

  const isLoading =
    activeTab === "tables"
      ? loadingTables
      : activeTab === "users"
      ? loadingUsers
      : loadingInfo;

  const isSystemDb = ["postgres", "template0", "template1"].includes(dbname);

  if (
    (loadingTables && activeTab === "tables") ||
    (loadingInfo && activeTab === "info")
  ) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: 64 }}>
        <Spinner size="large" />
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: "calc(100vh - 60px)",
        background: tokens.colorNeutralBackground2,
        padding: 32,
      }}
    >
      <div
        style={{ maxWidth: 1000, margin: "0 auto" }}
        onClick={(e) => {
          // Close expanded rows when clicking outside cards
          if (!(e.target as HTMLElement).closest("[data-card]")) {
            setExpandedTable(null);
            setExpandedUser(null);
          }
        }}
      >
        <div style={{ marginBottom: 24 }}>
          <Button
            appearance="subtle"
            icon={<HiOutlineArrowLeft size={16} />}
            onClick={() => router.back()}
            style={{ marginBottom: 16 }}
          >
            Back to Databases
          </Button>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 12,
                  background: tokens.colorBrandBackground2,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <HiOutlineDatabase
                  size={28}
                  style={{ color: tokens.colorBrandForeground1 }}
                />
              </div>
              <div>
                <Title2 style={{ marginBottom: 4 }}>{dbname}</Title2>
                <Caption1
                  style={{
                    color: tokens.colorNeutralForeground3,
                    display: "block",
                  }}
                >
                  {tables.length} table{tables.length !== 1 ? "s" : ""}
                </Caption1>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ marginBottom: 24 }}>
          <TabList selectedValue={activeTab} onTabSelect={handleTabSelect}>
            <Tab value="info" icon={<HiOutlineInformationCircle size={16} />}>
              Info
            </Tab>
            <Tab value="tables" icon={<HiOutlineTable size={16} />}>
              Tables
            </Tab>
            <Tab value="users" icon={<HiOutlineUser size={16} />}>
              Users
            </Tab>
          </TabList>
        </div>

        {error ? (
          <Card style={{ padding: 32, textAlign: "center" }}>
            <Body1 style={{ color: tokens.colorPaletteRedForeground1 }}>
              {error}
            </Body1>
            <Button
              appearance="secondary"
              style={{ marginTop: 16 }}
              onClick={() => router.back()}
            >
              Go Back
            </Button>
          </Card>
        ) : isLoading ? (
          <div
            style={{ display: "flex", justifyContent: "center", padding: 64 }}
          >
            <Spinner size="large" />
          </div>
        ) : activeTab === "tables" ? (
          /* Tables Tab */
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                alignItems: "center",
              }}
            >
              <Button
                appearance="primary"
                onClick={handleCreateDummyTable}
                disabled={creatingTable}
                icon={creatingTable ? <Spinner size="tiny" /> : undefined}
              >
                {creatingTable ? "Creating..." : "Create Dummy Table"}
              </Button>
            </div>
            {tables.length === 0 ? (
              <Card style={{ padding: 32, textAlign: "center" }}>
                <Body1 style={{ color: tokens.colorNeutralForeground3 }}>
                  No tables found in this database.
                </Body1>
              </Card>
            ) : (
              <div
                style={{ display: "flex", flexDirection: "column", gap: 12 }}
              >
                {tables.map((table) => {
                  const tableKey = `${table.schema}.${table.name}`;
                  const isExpanded = expandedTable === tableKey;
                  return (
                    <Card
                      key={tableKey}
                      data-card
                      style={{
                        padding: 16,
                        cursor: "pointer",
                        background: isExpanded
                          ? tokens.colorNeutralBackground3
                          : undefined,
                      }}
                      onClick={(e) => handleTableRowClick(tableKey, e)}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                          }}
                        >
                          <HiOutlineTable
                            size={32}
                            style={{ color: tokens.colorBrandForeground1 }}
                          />
                          <div>
                            <Title3 style={{ marginBottom: 4 }}>
                              {table.schema !== "public"
                                ? `${table.schema}.${table.name}`
                                : table.name}
                            </Title3>
                            <Caption1
                              style={{
                                color: tokens.colorNeutralForeground3,
                                display: "block",
                              }}
                            >
                              {table.rows !== null
                                ? `~${table.rows.toLocaleString()} rows`
                                : "Unknown rows"}{" "}
                              • {table.size} • Owner: {table.owner}
                            </Caption1>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <Link
                            href={`/app/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
                              table.schema !== "public"
                                ? `${table.schema}.${table.name}`
                                : table.name
                            )}`}
                          >
                            <Button appearance="primary">Browse</Button>
                          </Link>
                          <Link
                            href={`/app/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
                              table.schema !== "public"
                                ? `${table.schema}.${table.name}`
                                : table.name
                            )}/schema`}
                          >
                            <Button appearance="subtle">Schema</Button>
                          </Link>
                          <Button
                            appearance="subtle"
                            icon={
                              droppingTable ===
                              (table.schema !== "public"
                                ? `${table.schema}.${table.name}`
                                : table.name) ? (
                                <Spinner size="tiny" />
                              ) : (
                                <HiOutlineTrash size={18} />
                              )
                            }
                            onClick={() =>
                              handleDropTable(table.name, table.schema)
                            }
                            disabled={
                              droppingTable ===
                              (table.schema !== "public"
                                ? `${table.schema}.${table.name}`
                                : table.name)
                            }
                          />
                        </div>
                      </div>
                      {isExpanded && (
                        <div
                          style={{
                            marginTop: 16,
                            paddingTop: 16,
                            borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
                          }}
                        >
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "repeat(2, 1fr)",
                              gap: 16,
                            }}
                          >
                            <div>
                              <Caption1
                                style={{
                                  color: tokens.colorNeutralForeground3,
                                  display: "block",
                                  marginBottom: 4,
                                }}
                              >
                                Schema
                              </Caption1>
                              <Body1>{table.schema}</Body1>
                            </div>
                            <div>
                              <Caption1
                                style={{
                                  color: tokens.colorNeutralForeground3,
                                  display: "block",
                                  marginBottom: 4,
                                }}
                              >
                                Type
                              </Caption1>
                              <Body1>{table.type}</Body1>
                            </div>
                            <div>
                              <Caption1
                                style={{
                                  color: tokens.colorNeutralForeground3,
                                  display: "block",
                                  marginBottom: 4,
                                }}
                              >
                                Owner
                              </Caption1>
                              <Body1>{table.owner}</Body1>
                            </div>
                            <div>
                              <Caption1
                                style={{
                                  color: tokens.colorNeutralForeground3,
                                  display: "block",
                                  marginBottom: 4,
                                }}
                              >
                                Size
                              </Caption1>
                              <Body1>{table.size}</Body1>
                            </div>
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === "users" ? (
          /* Users Tab */
          users.length === 0 ? (
            <Card style={{ padding: 32, textAlign: "center" }}>
              <Body1 style={{ color: tokens.colorNeutralForeground3 }}>
                No users found.
              </Body1>
            </Card>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {users.map((user) => {
                const isExpanded = expandedUser === user.name;
                return (
                  <Card
                    key={user.name}
                    data-card
                    style={{
                      padding: 16,
                      cursor: "pointer",
                      background: isExpanded
                        ? tokens.colorNeutralBackground3
                        : undefined,
                    }}
                    onClick={(e) => handleUserRowClick(user.name, e)}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                        }}
                      >
                        <HiOutlineUser
                          size={32}
                          style={{ color: tokens.colorBrandForeground1 }}
                        />
                        <div>
                          <Title3 style={{ marginBottom: 4 }}>
                            {user.name}
                          </Title3>
                          <Caption1
                            style={{
                              color: tokens.colorNeutralForeground3,
                              display: "block",
                            }}
                          >
                            {[
                              user.superuser && "Superuser",
                              user.canlogin && "Login",
                              user.createdb && "Create DB",
                              user.createrole && "Create Role",
                              user.replication && "Replication",
                            ]
                              .filter(Boolean)
                              .join(" • ") || "No privileges"}
                          </Caption1>
                        </div>
                      </div>
                      <Button
                        appearance="subtle"
                        icon={
                          deletingUser === user.name ? (
                            <Spinner size="tiny" />
                          ) : (
                            <HiOutlineTrash size={18} />
                          )
                        }
                        onClick={() => handleDeleteUser(user.name)}
                        disabled={deletingUser === user.name || user.superuser}
                      />
                    </div>
                    {isExpanded && (
                      <div
                        style={{
                          marginTop: 16,
                          paddingTop: 16,
                          borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
                        }}
                      >
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(2, 1fr)",
                            gap: 16,
                          }}
                        >
                          <div>
                            <Caption1
                              style={{
                                color: tokens.colorNeutralForeground3,
                                display: "block",
                                marginBottom: 4,
                              }}
                            >
                              Superuser
                            </Caption1>
                            <Body1>{user.superuser ? "Yes" : "No"}</Body1>
                          </div>
                          <div>
                            <Caption1
                              style={{
                                color: tokens.colorNeutralForeground3,
                                display: "block",
                                marginBottom: 4,
                              }}
                            >
                              Can Login
                            </Caption1>
                            <Body1>{user.canlogin ? "Yes" : "No"}</Body1>
                          </div>
                          <div>
                            <Caption1
                              style={{
                                color: tokens.colorNeutralForeground3,
                                display: "block",
                                marginBottom: 4,
                              }}
                            >
                              Create Database
                            </Caption1>
                            <Body1>{user.createdb ? "Yes" : "No"}</Body1>
                          </div>
                          <div>
                            <Caption1
                              style={{
                                color: tokens.colorNeutralForeground3,
                                display: "block",
                                marginBottom: 4,
                              }}
                            >
                              Create Role
                            </Caption1>
                            <Body1>{user.createrole ? "Yes" : "No"}</Body1>
                          </div>
                          <div>
                            <Caption1
                              style={{
                                color: tokens.colorNeutralForeground3,
                                display: "block",
                                marginBottom: 4,
                              }}
                            >
                              Replication
                            </Caption1>
                            <Body1>{user.replication ? "Yes" : "No"}</Body1>
                          </div>
                        </div>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )
        ) : (
          /* Info Tab */
          databaseInfo && (
            <div>
              <Card
                style={{
                  padding: 24,
                  marginBottom: 24,
                  background: tokens.colorNeutralBackground1,
                  border: `1px solid ${tokens.colorNeutralStroke2}`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 16 }}
                  >
                    <div
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: 12,
                        background: tokens.colorBrandBackground2,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <HiOutlineDatabase
                        size={36}
                        style={{ color: tokens.colorBrandForeground1 }}
                      />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      <Title2
                        style={{
                          marginBottom: 8,
                          fontSize: 28,
                          fontWeight: 600,
                        }}
                      >
                        {databaseInfo.name}
                      </Title2>
                      <Caption1
                        style={{
                          color: tokens.colorNeutralForeground3,
                          fontSize: 13,
                          marginTop: 0,
                        }}
                      >
                        Database Information
                      </Caption1>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <Button
                      appearance="secondary"
                      icon={<HiOutlineDownload size={18} />}
                      onClick={handleExportSchema}
                    >
                      Export Schema
                    </Button>
                    <Button
                      appearance="secondary"
                      icon={<HiOutlineCode size={18} />}
                      onClick={openSqlDialog}
                    >
                      Run SQL
                    </Button>
                    <Button
                      appearance="subtle"
                      icon={<HiOutlinePencil size={18} />}
                      onClick={() => {
                        setNewName(databaseInfo.name);
                        setShowRenameDialog(true);
                      }}
                      disabled={isSystemDb}
                    >
                      Rename
                    </Button>
                    <Button
                      appearance="subtle"
                      icon={
                        deleting ? (
                          <Spinner size="tiny" />
                        ) : (
                          <HiOutlineTrash size={18} />
                        )
                      }
                      onClick={handleDeleteClick}
                      disabled={isSystemDb || deleting}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </Card>

              <Card
                style={{
                  padding: 32,
                  background: tokens.colorNeutralBackground1,
                  border: `1px solid ${tokens.colorNeutralStroke2}`,
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, 1fr)",
                    gap: 32,
                  }}
                >
                  <div
                    style={{
                      paddingBottom: 20,
                      borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                    }}
                  >
                    <Caption1
                      style={{
                        color: tokens.colorNeutralForeground3,
                        fontSize: 12,
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        marginBottom: 8,
                        display: "block",
                      }}
                    >
                      Owner
                    </Caption1>
                    <Body1 style={{ fontSize: 15, fontWeight: 500 }}>
                      {databaseInfo.owner}
                    </Body1>
                  </div>
                  <div
                    style={{
                      paddingBottom: 20,
                      borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                    }}
                  >
                    <Caption1
                      style={{
                        color: tokens.colorNeutralForeground3,
                        fontSize: 12,
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        marginBottom: 8,
                        display: "block",
                      }}
                    >
                      Size
                    </Caption1>
                    <Body1 style={{ fontSize: 15, fontWeight: 500 }}>
                      {databaseInfo.size}
                    </Body1>
                  </div>
                  <div style={{ paddingTop: 20 }}>
                    <Caption1
                      style={{
                        color: tokens.colorNeutralForeground3,
                        fontSize: 12,
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        marginBottom: 8,
                        display: "block",
                      }}
                    >
                      Encoding
                    </Caption1>
                    <Body1 style={{ fontSize: 15, fontWeight: 500 }}>
                      {databaseInfo.encoding}
                    </Body1>
                  </div>
                  <div style={{ paddingTop: 20 }}>
                    <Caption1
                      style={{
                        color: tokens.colorNeutralForeground3,
                        fontSize: 12,
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        marginBottom: 8,
                        display: "block",
                      }}
                    >
                      Collation
                    </Caption1>
                    <Body1 style={{ fontSize: 15, fontWeight: 500 }}>
                      {databaseInfo.collation}
                    </Body1>
                  </div>
                  <div
                    style={{
                      paddingTop: 20,
                      borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
                    }}
                  >
                    <Caption1
                      style={{
                        color: tokens.colorNeutralForeground3,
                        fontSize: 12,
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        marginBottom: 8,
                        display: "block",
                      }}
                    >
                      Character Type
                    </Caption1>
                    <Body1 style={{ fontSize: 15, fontWeight: 500 }}>
                      {databaseInfo.ctype}
                    </Body1>
                  </div>
                  <div
                    style={{
                      paddingTop: 20,
                      borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
                    }}
                  >
                    <Caption1
                      style={{
                        color: tokens.colorNeutralForeground3,
                        fontSize: 12,
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        marginBottom: 8,
                        display: "block",
                      }}
                    >
                      Connection Limit
                    </Caption1>
                    <Body1 style={{ fontSize: 15, fontWeight: 500 }}>
                      {databaseInfo.connection_limit === -1
                        ? "Unlimited"
                        : databaseInfo.connection_limit}
                    </Body1>
                  </div>
                </div>
              </Card>
            </div>
          )
        )}
        {confirmDialog}

        <Dialog
          open={showRenameDialog}
          onOpenChange={(_, data) => setShowRenameDialog(data.open)}
        >
          <DialogSurface>
            <form onSubmit={handleRename}>
              <DialogBody>
                <DialogTitle>Rename Database</DialogTitle>
                <DialogContent
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 16,
                    paddingTop: 16,
                  }}
                >
                  <div>
                    <Label htmlFor="newName">New Name</Label>
                    <Input
                      id="newName"
                      value={newName}
                      onChange={(_, d) => setNewName(d.value)}
                      style={{ width: "100%" }}
                      required
                    />
                  </div>
                  {renameError && (
                    <Body1 style={{ color: tokens.colorPaletteRedForeground1 }}>
                      {renameError}
                    </Body1>
                  )}
                </DialogContent>
                <DialogActions>
                  <Button
                    appearance="secondary"
                    onClick={() => setShowRenameDialog(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    appearance="primary"
                    type="submit"
                    disabled={renaming}
                  >
                    {renaming ? <Spinner size="tiny" /> : "Rename"}
                  </Button>
                </DialogActions>
              </DialogBody>
            </form>
          </DialogSurface>
        </Dialog>

        <Dialog
          open={showDeleteDialog}
          onOpenChange={(_, data) => {
            setShowDeleteDialog(data.open);
            if (!data.open) {
              setDeleteUser(false);
            }
          }}
        >
          <DialogSurface>
            <DialogBody>
              <DialogTitle>Delete Database</DialogTitle>
              <DialogContent
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 16,
                  paddingTop: 16,
                }}
              >
                <Body1>
                  Delete database &apos;{dbname}&apos;? This action cannot be
                  undone.
                </Body1>
                {userExists && (
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 8 }}
                  >
                    <Switch
                      checked={deleteUser}
                      onChange={(_, d) => setDeleteUser(d.checked)}
                    />
                    <Label style={{ cursor: "pointer", margin: 0 }}>
                      Also delete user &apos;{dbname}&apos; if it exists
                    </Label>
                  </div>
                )}
              </DialogContent>
              <DialogActions>
                <Button
                  appearance="secondary"
                  onClick={() => setShowDeleteDialog(false)}
                >
                  Cancel
                </Button>
                <Button
                  appearance="primary"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  {deleting ? <Spinner size="tiny" /> : "Delete"}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>

        {/* Run SQL Dialog */}
        <Dialog
          open={showSqlDialog}
          onOpenChange={(_, data) => {
            if (!data.open) setShowSqlDialog(false);
          }}
        >
          <DialogSurface style={{ maxWidth: 900, width: "90vw" }}>
            <DialogBody>
              <DialogTitle>Run SQL</DialogTitle>
              <DialogContent style={{ padding: "16px 0" }}>
                <TabList
                  selectedValue={sqlTab}
                  onTabSelect={handleSqlTabSelect}
                  style={{ marginBottom: 16 }}
                >
                  <Tab value="upload" icon={<HiOutlineUpload size={16} />}>
                    Upload File
                  </Tab>
                  <Tab value="paste" icon={<HiOutlineDocumentText size={16} />}>
                    Paste SQL
                  </Tab>
                </TabList>

                {sqlTab === "upload" ? (
                  <div>
                    <input
                      ref={sqlFileInputRef}
                      type="file"
                      accept=".sql,text/plain"
                      onChange={handleSqlFileSelect}
                      style={{ display: "none" }}
                    />
                    <div
                      onClick={() => sqlFileInputRef.current?.click()}
                      style={{
                        border: `2px dashed ${tokens.colorNeutralStroke1}`,
                        borderRadius: 8,
                        padding: 32,
                        textAlign: "center",
                        cursor: "pointer",
                        background: tokens.colorNeutralBackground3,
                        marginBottom: 16,
                      }}
                    >
                      <HiOutlineUpload
                        size={32}
                        style={{
                          color: tokens.colorNeutralForeground3,
                          marginBottom: 8,
                        }}
                      />
                      <Body1
                        style={{
                          color: tokens.colorNeutralForeground3,
                          display: "block",
                        }}
                      >
                        {sqlFile ? sqlFile.name : "Click to select a SQL file"}
                      </Body1>
                    </div>
                    {sqlContent && (
                      <div
                        style={{
                          border: `1px solid ${tokens.colorNeutralStroke1}`,
                          borderRadius: 4,
                          overflow: "hidden",
                        }}
                      >
                        <Editor
                          height="200px"
                          language="sql"
                          value={sqlContent}
                          onChange={(v) => setSqlContent(v || "")}
                          theme="vs-dark"
                          options={{
                            minimap: { enabled: false },
                            fontSize: 13,
                            lineNumbers: "on",
                            scrollBeyondLastLine: false,
                            wordWrap: "on",
                            readOnly: false,
                          }}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    style={{
                      border: `1px solid ${tokens.colorNeutralStroke1}`,
                      borderRadius: 4,
                      overflow: "hidden",
                    }}
                  >
                    <Editor
                      height="300px"
                      language="sql"
                      value={sqlContent}
                      onChange={(v) => setSqlContent(v || "")}
                      theme="vs-dark"
                      options={{
                        minimap: { enabled: false },
                        fontSize: 14,
                        lineNumbers: "on",
                        scrollBeyondLastLine: false,
                        wordWrap: "on",
                        tabSize: 2,
                      }}
                    />
                  </div>
                )}

                {/* SQL Result */}
                {sqlResult && (
                  <div
                    style={{
                      marginTop: 16,
                      padding: 16,
                      background: sqlResult.success
                        ? tokens.colorPaletteGreenBackground1
                        : tokens.colorPaletteRedBackground1,
                      borderRadius: 4,
                    }}
                  >
                    {sqlResult.success ? (
                      <Body1>
                        Executed {sqlResult.statements} statement
                        {sqlResult.statements !== 1 ? "s" : ""} successfully.
                        {sqlResult.totalRowsAffected > 0 &&
                          ` ${sqlResult.totalRowsAffected} row${
                            sqlResult.totalRowsAffected !== 1 ? "s" : ""
                          } affected.`}
                      </Body1>
                    ) : (
                      <Body1
                        style={{ color: tokens.colorPaletteRedForeground1 }}
                      >
                        Error: {sqlResult.error}
                      </Body1>
                    )}
                  </div>
                )}
              </DialogContent>
              <DialogActions>
                <Button
                  appearance="secondary"
                  onClick={() => setShowSqlDialog(false)}
                >
                  Close
                </Button>
                <Button
                  appearance="primary"
                  onClick={handleRunSql}
                  disabled={runningSql || !sqlContent.trim()}
                  icon={runningSql ? <Spinner size="tiny" /> : undefined}
                >
                  {runningSql ? "Running..." : "Run"}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      </div>
    </div>
  );
}
