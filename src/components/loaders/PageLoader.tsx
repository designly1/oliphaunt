"use client";

import { Spinner, Text, tokens } from "@fluentui/react-components";

export function PageLoader() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: tokens.colorNeutralBackground2,
        gap: 16,
      }}
    >
      <Spinner size="large" />
      <Text size={400} weight="semibold">LOADING</Text>
    </div>
  );
}

