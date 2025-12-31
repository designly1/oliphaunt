"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect } from "react";
import {
  Card,
  Input,
  Button,
  Label,
  Title2,
  Title3,
  Body1,
  Caption1,
  Badge,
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
  HiOutlinePencil,
  HiOutlinePlay,
  HiOutlineEye,
  HiOutlineEyeOff,
  HiOutlineDatabase,
} from "react-icons/hi";
import { Link } from "nextjs13-progress";
import { useDialog } from "@/hooks/useDialog";

interface Connection {
  id: number;
  name: string;
  host: string;
  port: number;
  username: string;
  ssl: number;
  created_at: string;
}

export default function ConnectionsPage() {
  const { confirm, dialog: confirmDialog } = useDialog();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [testing, setTesting] = useState<number | null>(null);
  const [testResult, setTestResult] = useState<{
    id: number;
    success: boolean;
    message: string;
  } | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("5432");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [ssl, setSsl] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadConnections();
  }, []);

  async function loadConnections() {
    const res = await fetch("/api/connections");
    if (res.ok) {
      const data = await res.json();
      setConnections(data.connections);
    }
    setLoading(false);
  }

  function resetForm() {
    setName("");
    setHost("");
    setPort("5432");
    setUsername("");
    setPassword("");
    setSsl(false);
    setShowPassword(false);
    setError("");
    setEditingId(null);
  }

  function openNew() {
    resetForm();
    setShowForm(true);
  }

  function openEdit(conn: Connection) {
    setName(conn.name);
    setHost(conn.host);
    setPort(String(conn.port));
    setUsername(conn.username);
    setPassword("");
    setSsl(!!conn.ssl);
    setEditingId(conn.id);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      const body = {
        name,
        host,
        port: parseInt(port),
        username,
        password: password || undefined,
        ssl,
      };
      const url = editingId
        ? `/api/connections/${editingId}`
        : "/api/connections";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Failed to save");
        return;
      }

      await loadConnections();
      setShowForm(false);
      resetForm();
    } catch {
      setError("Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    const confirmed = await confirm({
      title: "Delete Connection",
      message: "Delete this connection?",
      confirmText: "Delete",
      confirmButtonAppearance: "primary",
    });

    if (!confirmed) return;

    await fetch(`/api/connections/${id}`, { method: "DELETE" });
    await loadConnections();
  }

  async function handleTest(id: number) {
    setTesting(id);
    setTestResult(null);

    try {
      const res = await fetch(`/api/connections/${id}/test`, {
        method: "POST",
      });
      const data = await res.json();

      setTestResult({
        id,
        success: data.success,
        message: data.success ? data.version : data.error,
      });
    } catch {
      setTestResult({ id, success: false, message: "Test failed" });
    } finally {
      setTesting(null);
    }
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
      <div style={{ maxWidth: 800, margin: "0 auto" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 24,
          }}
        >
          <Title2>Connections</Title2>
          <Button
            appearance="primary"
            icon={<HiOutlinePlus size={18} />}
            onClick={openNew}
          >
            New Connection
          </Button>
        </div>

        {connections.length === 0 ? (
          <Card style={{ padding: 32, textAlign: "center" }}>
            <Body1>No connections yet. Create one to get started.</Body1>
          </Card>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {connections.map((conn) => (
              <Card key={conn.id} style={{ padding: 16 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <div>
                    <Title3 style={{ marginBottom: 4 }}>{conn.name}</Title3>
                    <Caption1
                      style={{
                        color: tokens.colorNeutralForeground3,
                        display: "block",
                      }}
                    >
                      {conn.username}@{conn.host}:{conn.port}
                    </Caption1>
                    {conn.ssl ? (
                      <Badge
                        appearance="tint"
                        color="success"
                        style={{ marginTop: 8, display: "inline-block" }}
                      >
                        SSL
                      </Badge>
                    ) : null}
                    {testResult?.id === conn.id && (
                      <div
                        style={{
                          marginTop: 8,
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                        }}
                      >
                        <Badge
                          appearance="filled"
                          color={testResult.success ? "success" : "danger"}
                          style={{ alignSelf: "flex-start" }}
                        >
                          {testResult.success ? "Connected" : "Failed"}
                        </Badge>
                        <Caption1
                          style={{ color: tokens.colorNeutralForeground3 }}
                        >
                          {testResult.message}
                        </Caption1>
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <Link href={`/app/connections/${conn.id}/databases`}>
                      <Button
                        appearance="primary"
                        icon={<HiOutlineDatabase size={18} />}
                      >
                        Databases
                      </Button>
                    </Link>
                    <Button
                      appearance="subtle"
                      icon={
                        testing === conn.id ? (
                          <Spinner size="tiny" />
                        ) : (
                          <HiOutlinePlay size={18} />
                        )
                      }
                      onClick={() => handleTest(conn.id)}
                      disabled={testing === conn.id}
                    >
                      Test
                    </Button>
                    <Button
                      appearance="subtle"
                      icon={<HiOutlinePencil size={18} />}
                      onClick={() => openEdit(conn)}
                    >
                      Edit
                    </Button>
                    <Button
                      appearance="subtle"
                      icon={<HiOutlineTrash size={18} />}
                      onClick={() => handleDelete(conn.id)}
                    />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        <Dialog
          open={showForm}
          onOpenChange={(_, data) => setShowForm(data.open)}
        >
          <DialogSurface>
            <form onSubmit={handleSubmit}>
              <DialogBody>
                <DialogTitle>
                  {editingId ? "Edit Connection" : "New Connection"}
                </DialogTitle>
                <DialogContent
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 16,
                    paddingTop: 16,
                  }}
                >
                  <div>
                    <Label htmlFor="name">Connection Name</Label>
                    <Input
                      id="name"
                      value={name}
                      onChange={(_, d) => setName(d.value)}
                      style={{ width: "100%" }}
                      required
                    />
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 100px",
                      gap: 16,
                    }}
                  >
                    <div>
                      <Label htmlFor="host">Host</Label>
                      <Input
                        id="host"
                        value={host}
                        onChange={(_, d) => setHost(d.value)}
                        style={{ width: "100%" }}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="port">Port</Label>
                      <Input
                        id="port"
                        type="number"
                        value={port}
                        onChange={(_, d) => setPort(d.value)}
                        style={{ width: "100%" }}
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="username">Username</Label>
                    <Input
                      id="username"
                      value={username}
                      onChange={(_, d) => setUsername(d.value)}
                      style={{ width: "100%" }}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="password">
                      Password {editingId && "(leave blank to keep current)"}
                    </Label>
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(_, d) => setPassword(d.value)}
                      style={{ width: "100%" }}
                      contentAfter={
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          style={{
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            padding: 4,
                            display: "flex",
                          }}
                        >
                          {showPassword ? (
                            <HiOutlineEyeOff size={18} />
                          ) : (
                            <HiOutlineEye size={18} />
                          )}
                        </button>
                      }
                    />
                  </div>
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 8 }}
                  >
                    <Switch
                      checked={ssl}
                      onChange={(_, d) => setSsl(d.checked)}
                    />
                    <Label>Use SSL</Label>
                  </div>
                  {error && (
                    <Body1 style={{ color: tokens.colorPaletteRedForeground1 }}>
                      {error}
                    </Body1>
                  )}
                </DialogContent>
                <DialogActions>
                  <Button
                    appearance="secondary"
                    onClick={() => setShowForm(false)}
                  >
                    Cancel
                  </Button>
                  <Button appearance="primary" type="submit" disabled={saving}>
                    {saving ? (
                      <Spinner size="tiny" />
                    ) : editingId ? (
                      "Save"
                    ) : (
                      "Create"
                    )}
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
