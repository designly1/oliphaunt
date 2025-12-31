"use client";

export const dynamic = "force-dynamic";

import { useState } from "react";
import { useRouter } from "nextjs13-progress";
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

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }

      router.push("/");
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: tokens.colorNeutralBackground2,
        padding: 16,
      }}
    >
      <Card style={{ width: "100%", maxWidth: 400, padding: 32 }}>
        <Title2 style={{ marginBottom: 24, textAlign: "center" }}>
          Sign In
        </Title2>

        <form onSubmit={handleSubmit}>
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
              required
            />
          </div>

          <div style={{ marginBottom: 24 }}>
            <Label
              htmlFor="password"
              style={{ marginBottom: 4, display: "block" }}
            >
              Password
            </Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e, data) => setPassword(data.value)}
              style={{ width: "100%" }}
              required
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

          <Button
            appearance="primary"
            type="submit"
            disabled={loading}
            style={{ width: "100%" }}
          >
            {loading ? <Spinner size="tiny" /> : "Sign In"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
