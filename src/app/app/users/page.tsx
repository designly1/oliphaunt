"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect } from "react";
import { Link } from "nextjs13-progress";
import {
  Card,
  Title2,
  Title3,
  Body1,
  Caption1,
  Badge,
  tokens,
  Spinner,
  Input,
  Button,
  Dialog,
  DialogSurface,
  DialogTitle,
  DialogBody,
  DialogActions,
  DialogContent,
  Label,
} from "@fluentui/react-components";
import { useDialog } from "@/hooks/useDialog";
import {
  HiOutlineUser,
  HiOutlineServer,
  HiOutlineSearch,
  HiOutlineShieldCheck,
  HiOutlineDatabase,
  HiOutlineTrash,
  HiOutlineKey,
} from "react-icons/hi";

interface User {
  name: string;
  superuser: boolean;
  canlogin: boolean;
  createdb: boolean;
  createrole: boolean;
  replication: boolean;
  connectionId: number;
  connectionName: string;
}

interface ConnectionError {
  connectionName: string;
  error: string;
}

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [errors, setErrors] = useState<ConnectionError[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const { confirm, dialog } = useDialog();

  // Password change dialog state
  const [passwordDialogUser, setPasswordDialogUser] = useState<User | null>(
    null
  );
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    loadUsers();
  }, []);

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await fetch("/api/users");
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
        setErrors(data.errors || []);
      }
    } catch {
      // Error loading users
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteUser(user: User) {
    const confirmed = await confirm({
      title: "Delete User",
      message: `Are you sure you want to delete the user "${user.name}" from ${user.connectionName}?

This will revoke all privileges and remove the user from all groups. Ownership of all objects owned by this user will be transferred to the superuser. If the user has dependent objects (grants, memberships, or other dependencies), they may be automatically removed. This action cannot be undone.`,
      confirmText: "Delete",
      requireInput: user.name,
    });

    if (!confirmed) return;

    try {
      const res = await fetch(
        `/api/users?connectionId=${
          user.connectionId
        }&username=${encodeURIComponent(user.name)}`,
        { method: "DELETE" }
      );

      if (res.ok) {
        const data = await res.json();
        setUsers((prev) =>
          prev.filter(
            (u) =>
              !(u.connectionId === user.connectionId && u.name === user.name)
          )
        );
        // Show warning if CASCADE was used
        if (data.warning) {
          await confirm({
            title: "User Deleted",
            message: data.warning,
            confirmText: "OK",
            cancelText: "OK",
          });
        }
      } else {
        const data = await res.json();
        await confirm({
          title: "Error",
          message: data.error || "Failed to delete user",
          confirmText: "OK",
          cancelText: "OK",
        });
      }
    } catch {
      await confirm({
        title: "Error",
        message: "Failed to delete user",
        confirmText: "OK",
        cancelText: "OK",
      });
    }
  }

  function openPasswordDialog(user: User) {
    setPasswordDialogUser(user);
    setNewPassword("");
    setConfirmPassword("");
    setPasswordError("");
  }

  function closePasswordDialog() {
    setPasswordDialogUser(null);
    setNewPassword("");
    setConfirmPassword("");
    setPasswordError("");
  }

  async function handleChangePassword() {
    if (!passwordDialogUser) return;

    // Validate passwords
    if (!newPassword) {
      setPasswordError("Password is required");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("Password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match");
      return;
    }

    setChangingPassword(true);
    setPasswordError("");

    try {
      const res = await fetch("/api/users", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          connectionId: passwordDialogUser.connectionId,
          username: passwordDialogUser.name,
          password: newPassword,
        }),
      });

      if (res.ok) {
        closePasswordDialog();
        await confirm({
          title: "Success",
          message: `Password for "${passwordDialogUser.name}" has been changed.`,
          confirmText: "OK",
          cancelText: "OK",
        });
      } else {
        const data = await res.json();
        setPasswordError(data.error || "Failed to change password");
      }
    } catch {
      setPasswordError("Failed to change password");
    } finally {
      setChangingPassword(false);
    }
  }

  const filteredUsers = users.filter(
    (user) =>
      user.name.toLowerCase().includes(search.toLowerCase()) ||
      user.connectionName.toLowerCase().includes(search.toLowerCase())
  );

  // Group users by connection
  const usersByConnection = filteredUsers.reduce((acc, user) => {
    const key = `${user.connectionId}-${user.connectionName}`;
    if (!acc[key]) {
      acc[key] = {
        connectionId: user.connectionId,
        connectionName: user.connectionName,
        users: [],
      };
    }
    acc[key].users.push(user);
    return acc;
  }, {} as Record<string, { connectionId: number; connectionName: string; users: User[] }>);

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
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 24,
          }}
        >
          <Title2>User Manager</Title2>
        </div>

        {/* Search */}
        <div style={{ marginBottom: 24 }}>
          <Input
            contentBefore={<HiOutlineSearch size={16} />}
            placeholder="Search users or connections..."
            value={search}
            onChange={(_, d) => setSearch(d.value)}
            style={{ width: "100%", maxWidth: 400 }}
          />
        </div>

        {/* Errors */}
        {errors.length > 0 && (
          <Card
            style={{
              padding: 16,
              marginBottom: 24,
              background: tokens.colorPaletteRedBackground1,
            }}
          >
            <Body1 style={{ fontWeight: 600, marginBottom: 8 }}>
              Connection Errors
            </Body1>
            {errors.map((err, i) => (
              <Caption1 key={i} style={{ display: "block" }}>
                {err.connectionName}: {err.error}
              </Caption1>
            ))}
          </Card>
        )}

        {/* Stats */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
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
                  Total Users
                </Caption1>
                <Title3 style={{ display: "block", marginTop: 4 }}>
                  {users.length}
                </Title3>
              </div>
              <HiOutlineUser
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
                  Superusers
                </Caption1>
                <Title3 style={{ display: "block", marginTop: 4 }}>
                  {users.filter((u) => u.superuser).length}
                </Title3>
              </div>
              <HiOutlineShieldCheck
                size={24}
                style={{ color: tokens.colorPaletteRedForeground1, width: 24 }}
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
                  Can Create DB
                </Caption1>
                <Title3 style={{ display: "block", marginTop: 4 }}>
                  {users.filter((u) => u.createdb).length}
                </Title3>
              </div>
              <HiOutlineDatabase
                size={24}
                style={{ color: tokens.colorBrandForeground1, width: 24 }}
              />
            </div>
          </Card>
        </div>

        {/* Users by Connection */}
        {Object.keys(usersByConnection).length === 0 ? (
          <Card style={{ padding: 32, textAlign: "center" }}>
            <Body1 style={{ color: tokens.colorNeutralForeground3 }}>
              {search
                ? "No users match your search."
                : "No users found. Add a connection to get started."}
            </Body1>
          </Card>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {Object.values(usersByConnection).map((group) => (
              <div key={group.connectionId}>
                <Link
                  href={`/app/connections/${group.connectionId}/databases`}
                  style={{
                    textDecoration: "none",
                    color: "inherit",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 12,
                  }}
                >
                  <HiOutlineServer
                    size={18}
                    style={{ color: tokens.colorBrandForeground1 }}
                  />
                  <Title3>{group.connectionName}</Title3>
                </Link>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(280px, 1fr))",
                    gap: 12,
                  }}
                >
                  {group.users.map((user) => {
                    const privileges = [
                      user.canlogin && "Login",
                      user.createdb && "Create DB",
                      user.createrole && "Create Role",
                      user.replication && "Replication",
                    ].filter(Boolean) as string[];

                    return (
                      <Card
                        key={`${group.connectionId}-${user.name}`}
                        style={{
                          padding: 16,
                          display: "flex",
                          flexDirection: "column",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                          }}
                        >
                          <div
                            style={{
                              width: 40,
                              height: 40,
                              borderRadius: "50%",
                              background: user.superuser
                                ? tokens.colorPaletteRedBackground2
                                : tokens.colorBrandBackground2,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            {user.superuser ? (
                              <HiOutlineShieldCheck
                                size={20}
                                style={{
                                  color: tokens.colorPaletteRedForeground1,
                                }}
                              />
                            ) : (
                              <HiOutlineUser
                                size={20}
                                style={{ color: tokens.colorBrandForeground1 }}
                              />
                            )}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                flexWrap: "wrap",
                              }}
                            >
                              <Body1 style={{ fontWeight: 600 }}>
                                {user.name}
                              </Body1>
                              {user.superuser && (
                                <Badge
                                  appearance="tint"
                                  color="danger"
                                  size="small"
                                >
                                  Superuser
                                </Badge>
                              )}
                            </div>
                          </div>
                          <Button
                            appearance="subtle"
                            icon={<HiOutlineKey size={16} />}
                            onClick={() => openPasswordDialog(user)}
                            title="Change password"
                          />
                          {!user.superuser && (
                            <Button
                              appearance="subtle"
                              icon={<HiOutlineTrash size={16} />}
                              onClick={() => handleDeleteUser(user)}
                              title="Delete user"
                            />
                          )}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 6,
                            marginTop: 12,
                            minHeight: 22,
                          }}
                        >
                          {privileges.map((privilege) => (
                            <Badge
                              key={privilege}
                              appearance="outline"
                              size="small"
                            >
                              {privilege}
                            </Badge>
                          ))}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {dialog}

      {/* Password Change Dialog */}
      <Dialog
        open={passwordDialogUser !== null}
        onOpenChange={(_, data) => !data.open && closePasswordDialog()}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>Change Password</DialogTitle>
            <DialogContent
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 16,
                paddingTop: 16,
              }}
            >
              <Body1>
                Change password for &quot;{passwordDialogUser?.name}&quot; on{" "}
                {passwordDialogUser?.connectionName}
              </Body1>
              <div>
                <Label htmlFor="new-password">New Password</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(_, d) => setNewPassword(d.value)}
                  style={{ width: "100%", marginTop: 4 }}
                  autoFocus
                />
              </div>
              <div>
                <Label htmlFor="confirm-password">Confirm Password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(_, d) => setConfirmPassword(d.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleChangePassword();
                    }
                  }}
                  style={{ width: "100%", marginTop: 4 }}
                />
              </div>
              {passwordError && (
                <Body1 style={{ color: tokens.colorPaletteRedForeground1 }}>
                  {passwordError}
                </Body1>
              )}
            </DialogContent>
            <DialogActions>
              <Button
                appearance="secondary"
                onClick={closePasswordDialog}
                disabled={changingPassword}
              >
                Cancel
              </Button>
              <Button
                appearance="primary"
                onClick={handleChangePassword}
                disabled={changingPassword || !newPassword || !confirmPassword}
              >
                {changingPassword ? "Changing..." : "Change Password"}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </div>
  );
}
