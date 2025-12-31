"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect, use } from "react";
import { useRouter } from "nextjs13-progress";
import {
  Card,
  Input,
  Button,
  Label,
  Title2,
  Title3,
  Body1,
  Caption1,
  tokens,
  Spinner,
  Dialog,
  DialogSurface,
  DialogTitle,
  DialogBody,
  DialogActions,
  DialogContent,
  Switch,
} from "@fluentui/react-components";
import {
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineArrowLeft,
  HiOutlineDatabase,
} from "react-icons/hi";
import { useDialog } from "@/hooks/useDialog";

interface Database {
  name: string;
  owner: string;
  encoding: string;
  size: string;
}

export default function DatabasesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useDialog();
  const [databases, setDatabases] = useState<Database[]>([]);
  const [connectionName, setConnectionName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newDbName, setNewDbName] = useState("");
  const [createNewUser, setCreateNewUser] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError("");

      const res = await fetch(`/api/connections/${id}/databases`);
      if (res.ok) {
        const data = await res.json();
        setDatabases(data.databases);
        setConnectionName(data.connection.name);
      } else {
        const data = await res.json();
        setError(data.error || "Failed to load databases");
      }
      setLoading(false);
    }
    load();
  }, [id]);

  async function loadDatabases() {
    setLoading(true);
    setError("");

    const res = await fetch(`/api/connections/${id}/databases`);
    if (res.ok) {
      const data = await res.json();
      setDatabases(data.databases);
      setConnectionName(data.connection.name);
    } else {
      const data = await res.json();
      setError(data.error || "Failed to load databases");
    }
    setLoading(false);
  }

  function viewTables(db: Database) {
    router.push(`/app/connections/${id}/databases/${db.name}/manage`);
  }

  function resetCreateForm() {
    setNewDbName("");
    setCreateNewUser(false);
    setNewUsername("");
    setNewUserPassword("");
    setCreateError("");
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateError("");

    const body: Record<string, string> = { name: newDbName };
    if (createNewUser && newUsername && newUserPassword) {
      body.newUser = newUsername;
      body.newUserPassword = newUserPassword;
    }

    const res = await fetch(`/api/connections/${id}/databases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      setShowCreateDialog(false);
      resetCreateForm();
      await loadDatabases();
    } else {
      const data = await res.json();
      setCreateError(data.error || "Failed to create database");
    }
    setCreating(false);
  }

  async function handleDelete(dbname: string) {
    const confirmed = await confirm({
      title: "Delete Database",
      message: `Delete database "${dbname}"? This action cannot be undone.`,
      confirmText: "Delete",
      confirmButtonAppearance: "primary",
      requireInput: "delete",
    });

    if (!confirmed) return;

    setDeleting(dbname);
    const res = await fetch(`/api/connections/${id}/databases/${dbname}`, {
      method: "DELETE",
    });

    if (res.ok) {
      await loadDatabases();
    } else {
      const data = await res.json();
      await confirm({
        title: "Error",
        message: data.error || "Failed to delete database",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
    }
    setDeleting(null);
  }

  if (loading) {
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
      <div style={{ maxWidth: 1400, margin: "0 auto" }}>
        <div style={{ marginBottom: 24 }}>
          <Button
            appearance="subtle"
            icon={<HiOutlineArrowLeft size={16} />}
            onClick={() => router.back()}
            style={{ marginBottom: 16 }}
          >
            Back to Connections
          </Button>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <Title2>Databases</Title2>
              <Caption1
                style={{
                  color: tokens.colorNeutralForeground3,
                  marginTop: 4,
                  display: "block",
                }}
              >
                {connectionName}
              </Caption1>
            </div>
            <Button
              appearance="primary"
              icon={<HiOutlinePlus size={18} />}
              onClick={() => setShowCreateDialog(true)}
            >
              New Database
            </Button>
          </div>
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
        ) : databases.length === 0 ? (
          <Card style={{ padding: 32, textAlign: "center" }}>
            <Body1>No databases found.</Body1>
          </Card>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
              gap: 16,
            }}
          >
            {databases.map((db) => (
              <Card key={db.name} style={{ padding: 20 }}>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 16,
                    height: "100%",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 12,
                    }}
                  >
                    <HiOutlineDatabase
                      size={40}
                      style={{ color: tokens.colorBrandForeground1 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Title3
                        style={{
                          marginBottom: 8,
                          wordBreak: "break-word",
                        }}
                      >
                        {db.name}
                      </Title3>
                      <Caption1
                        style={{
                          color: tokens.colorNeutralForeground3,
                          display: "block",
                          marginBottom: 4,
                        }}
                      >
                        Owner: {db.owner}
                      </Caption1>
                      <Caption1
                        style={{
                          color: tokens.colorNeutralForeground3,
                          display: "block",
                          marginBottom: 4,
                        }}
                      >
                        {db.encoding}
                      </Caption1>
                      <Caption1
                        style={{
                          color: tokens.colorNeutralForeground3,
                          display: "block",
                        }}
                      >
                        {db.size}
                      </Caption1>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      marginTop: "auto",
                    }}
                  >
                    <Button
                      appearance="primary"
                      onClick={() => viewTables(db)}
                      style={{ flex: 1 }}
                    >
                      Manage
                    </Button>
                    <Button
                      appearance="subtle"
                      icon={
                        deleting === db.name ? (
                          <Spinner size="tiny" />
                        ) : (
                          <HiOutlineTrash size={18} />
                        )
                      }
                      onClick={() => handleDelete(db.name)}
                      disabled={
                        deleting === db.name ||
                        ["postgres", "template0", "template1"].includes(db.name)
                      }
                    />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        <Dialog
          open={showCreateDialog}
          onOpenChange={(_, data) => {
            setShowCreateDialog(data.open);
            if (!data.open) resetCreateForm();
          }}
        >
          <DialogSurface>
            <form onSubmit={handleCreate}>
              <DialogBody>
                <DialogTitle>Create Database</DialogTitle>
                <DialogContent
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 16,
                    paddingTop: 16,
                  }}
                >
                  <div>
                    <Label htmlFor="dbname">Database Name</Label>
                    <Input
                      id="dbname"
                      value={newDbName}
                      onChange={(_, d) => {
                        setNewDbName(d.value);
                        if (createNewUser && !newUsername) {
                          setNewUsername(d.value);
                        }
                      }}
                      style={{ width: "100%" }}
                      required
                      placeholder="my_database"
                    />
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 0,
                    }}
                  >
                    <Switch
                      checked={createNewUser}
                      onChange={(_, d) => {
                        setCreateNewUser(d.checked);
                        if (d.checked && newDbName) {
                          setNewUsername(newDbName);
                        }
                      }}
                    />
                    <Label
                      onClick={(e) => {
                        e.preventDefault();
                        const newValue = !createNewUser;
                        setCreateNewUser(newValue);
                        if (newValue && newDbName) {
                          setNewUsername(newDbName);
                        }
                      }}
                      style={{
                        cursor: "pointer",
                        margin: 0,
                        userSelect: "none",
                      }}
                    >
                      Create a new user
                    </Label>
                  </div>
                  {createNewUser && (
                    <>
                      <div>
                        <Label htmlFor="newUsername">Username</Label>
                        <Input
                          id="newUsername"
                          value={newUsername}
                          onChange={(_, d) => setNewUsername(d.value)}
                          style={{ width: "100%" }}
                          required={createNewUser}
                          placeholder="db_user"
                        />
                      </div>
                      <div>
                        <Label htmlFor="newUserPassword">Password</Label>
                        <Input
                          id="newUserPassword"
                          type="password"
                          value={newUserPassword}
                          onChange={(_, d) => setNewUserPassword(d.value)}
                          style={{ width: "100%" }}
                          required={createNewUser}
                          placeholder="••••••••"
                        />
                      </div>
                      <Caption1
                        style={{ color: tokens.colorNeutralForeground3 }}
                      >
                        The new user will be created and granted full access to
                        this database.
                      </Caption1>
                    </>
                  )}
                  {createError && (
                    <Body1 style={{ color: tokens.colorPaletteRedForeground1 }}>
                      {createError}
                    </Body1>
                  )}
                </DialogContent>
                <DialogActions>
                  <Button
                    appearance="secondary"
                    onClick={() => setShowCreateDialog(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    appearance="primary"
                    type="submit"
                    disabled={creating}
                  >
                    {creating ? <Spinner size="tiny" /> : "Create"}
                  </Button>
                </DialogActions>
              </DialogBody>
            </form>
          </DialogSurface>
        </Dialog>
        {confirmDialog}
      </div>
    </div>
  );
}
