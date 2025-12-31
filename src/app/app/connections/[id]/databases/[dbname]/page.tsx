"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect, use, useCallback } from "react";
import { useRouter } from "nextjs13-progress";
import {
  Card,
  Input,
  Button,
  Label,
  Title2,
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
} from "@fluentui/react-components";
import {
  HiOutlineArrowLeft,
  HiOutlineDatabase,
  HiOutlinePencil,
  HiOutlineTrash,
} from "react-icons/hi";
import { useDialog } from "@/hooks/useDialog";

interface DatabaseInfo {
  name: string;
  owner: string;
  encoding: string;
  size: string;
  collation: string;
  ctype: string;
  connection_limit: number;
}

export default function DatabaseInfoPage({
  params,
}: {
  params: Promise<{ id: string; dbname: string }>;
}) {
  const { id, dbname } = use(params);
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useDialog();
  const [database, setDatabase] = useState<DatabaseInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const loadDatabase = useCallback(async () => {
    setLoading(true);
    setError("");

    const res = await fetch(`/api/connections/${id}/databases/${dbname}`);
    if (res.ok) {
      const data = await res.json();
      setDatabase(data.database);
    } else {
      const data = await res.json();
      setError(data.error || "Failed to load database");
    }
    setLoading(false);
  }, [id, dbname]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDatabase();
  }, [loadDatabase]);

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
      router.push(`/app/connections/${id}/databases/${newName}`);
    } else {
      const data = await res.json();
      setRenameError(data.error || "Failed to rename database");
    }
    setRenaming(false);
  }

  async function handleDelete() {
    const confirmed = await confirm({
      title: "Delete Database",
      message: `Delete database "${dbname}"? This action cannot be undone.`,
      confirmText: "Delete",
      confirmButtonAppearance: "primary",
      requireInput: "delete",
    });

    if (!confirmed) return;

    setDeleting(true);
    const res = await fetch(`/api/connections/${id}/databases/${dbname}`, {
      method: "DELETE",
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

  const isSystemDb = ["postgres", "template0", "template1"].includes(dbname);

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: 64 }}>
        <Spinner size="large" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        style={{
          minHeight: "calc(100vh - 60px)",
          background: tokens.colorNeutralBackground2,
          padding: 32,
        }}
      >
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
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
        </div>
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
      <div style={{ maxWidth: 1000, margin: "0 auto" }}>
        <div style={{ marginBottom: 32 }}>
          <button
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: tokens.colorBrandForeground1,
              textDecoration: "none",
              marginBottom: 20,
              fontSize: 14,
              fontWeight: 500,
            }}
            onClick={() => router.back()}
          >
            <HiOutlineArrowLeft size={18} />
            Back to Databases
          </button>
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
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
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
                    style={{ marginBottom: 8, fontSize: 28, fontWeight: 600 }}
                  >
                    {database?.name}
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
                  appearance="subtle"
                  icon={<HiOutlinePencil size={18} />}
                  onClick={() => {
                    setNewName(database?.name || "");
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
                  onClick={handleDelete}
                  disabled={isSystemDb || deleting}
                >
                  Delete
                </Button>
              </div>
            </div>
          </Card>
        </div>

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
                {database?.owner}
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
                {database?.size}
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
                {database?.encoding}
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
                {database?.collation}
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
                {database?.ctype}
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
                {database?.connection_limit === -1
                  ? "Unlimited"
                  : database?.connection_limit}
              </Body1>
            </div>
          </div>
        </Card>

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
        {confirmDialog}
      </div>
    </div>
  );
}
