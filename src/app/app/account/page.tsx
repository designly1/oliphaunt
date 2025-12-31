"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect } from "react";
import {
  Card,
  Input,
  Button,
  Label,
  Title2,
  Body1,
  tokens,
  Spinner,
} from "@fluentui/react-components";
import { HiOutlineEye, HiOutlineEyeOff } from "react-icons/hi";

export default function AccountPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadUser() {
      const res = await fetch("/api/auth/account");
      if (res.ok) {
        const data = await res.json();
        setName(data.user.name);
        setEmail(data.user.email);
      }
      setLoading(false);
    }
    loadUser();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);

    try {
      const res = await fetch("/api/auth/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password: password || undefined }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Update failed");
        return;
      }

      setName(data.user.name);
      setEmail(data.user.email);
      setPassword("");
      setMessage("Account updated successfully");
    } catch {
      setError("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          padding: 64,
        }}
      >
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
      <div style={{ maxWidth: 500, margin: "0 auto" }}>
        <Card style={{ padding: 32 }}>
          <Title2 style={{ marginBottom: 24 }}>Account Settings</Title2>

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 16 }}>
              <Label
                htmlFor="name"
                style={{ marginBottom: 4, display: "block" }}
              >
                Name
              </Label>
              <Input
                id="name"
                value={name}
                onChange={(e, data) => setName(data.value)}
                style={{ width: "100%" }}
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <Label
                htmlFor="email"
                style={{ marginBottom: 4, display: "block" }}
              >
                Email
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e, data) => setEmail(data.value)}
                style={{ width: "100%" }}
              />
            </div>

            <div style={{ marginBottom: 24 }}>
              <Label
                htmlFor="password"
                style={{ marginBottom: 4, display: "block" }}
              >
                New Password (leave blank to keep current)
              </Label>
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e, data) => setPassword(data.value)}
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
                      alignItems: "center",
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

            {error && (
              <Body1
                style={{
                  color: tokens.colorPaletteRedForeground1,
                  marginBottom: 16,
                  display: "block",
                }}
              >
                {error}
              </Body1>
            )}

            {message && (
              <Body1
                style={{
                  color: tokens.colorPaletteGreenForeground1,
                  marginBottom: 16,
                  display: "block",
                }}
              >
                {message}
              </Body1>
            )}

            <Button
              appearance="primary"
              type="submit"
              disabled={saving}
              style={{ width: "100%" }}
            >
              {saving ? <Spinner size="tiny" /> : "Save Changes"}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
