"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect, use } from "react";
import { Link } from "nextjs13-progress";
import { useRouter } from "nextjs13-progress";
import {
  Card,
  Button,
  Title2,
  Title3,
  Body1,
  Caption1,
  tokens,
  Spinner,
  Checkbox,
} from "@fluentui/react-components";
import {
  HiOutlineArrowLeft,
  HiOutlineTable,
  HiOutlineKey,
  HiOutlineLink,
  HiOutlineDatabase,
  HiOutlineTrash,
} from "react-icons/hi";
import { useDialog } from "@/hooks/useDialog";

interface Column {
  name: string;
  type: string;
  udt_type: string;
  max_length: number | null;
  numeric_precision: number | null;
  numeric_scale: number | null;
  nullable: string;
  default_value: string | null;
  position: number;
}

interface Index {
  index_name: string;
  is_unique: boolean;
  is_primary: boolean;
  columns: string[] | string; // PostgreSQL array_agg may return as string
}

interface ForeignKey {
  constraint_name: string;
  column_name: string;
  foreign_schema: string;
  foreign_table: string;
  foreign_column: string;
}

interface CheckConstraint {
  constraint_name: string;
  check_clause: string;
}

interface TableStats {
  total_size: string;
  table_size: string;
  indexes_size: string;
  estimated_rows: number;
}

interface SchemaData {
  table: { schema: string; name: string };
  columns: Column[];
  primaryKey: string[];
  indexes: Index[];
  foreignKeys: ForeignKey[];
  checkConstraints: CheckConstraint[];
  stats: TableStats | null;
}

export default function SchemaPage({
  params,
}: {
  params: Promise<{ id: string; dbname: string; table: string }>;
}) {
  const { id, dbname, table } = use(params);
  const decodedTable = decodeURIComponent(table);
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useDialog();

  const [schema, setSchema] = useState<SchemaData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedIndexes, setSelectedIndexes] = useState<Set<string>>(
    new Set()
  );
  const [droppingIndexes, setDroppingIndexes] = useState(false);

  useEffect(() => {
    async function loadSchema() {
      setLoading(true);
      setError("");

      const res = await fetch(
        `/api/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
          table
        )}/schema`
      );

      if (res.ok) {
        const result = await res.json();
        setSchema(result);
      } else {
        const result = await res.json();
        setError(result.error || "Failed to load schema");
      }
      setLoading(false);
    }

    loadSchema();
  }, [id, dbname, table]);

  function formatColumnType(col: Column): string {
    let type = col.type;
    if (col.max_length) {
      type += `(${col.max_length})`;
    } else if (col.numeric_precision) {
      type += `(${col.numeric_precision}`;
      if (col.numeric_scale) {
        type += `, ${col.numeric_scale}`;
      }
      type += ")";
    }
    return type;
  }

  // Get non-primary indexes (primary key indexes cannot be dropped directly)
  const droppableIndexes =
    schema?.indexes.filter((idx) => !idx.is_primary) || [];

  const allDroppableSelected =
    droppableIndexes.length > 0 &&
    droppableIndexes.every((idx) => selectedIndexes.has(idx.index_name));

  const someSelected = selectedIndexes.size > 0;

  function handleSelectAll() {
    if (allDroppableSelected) {
      setSelectedIndexes(new Set());
    } else {
      setSelectedIndexes(
        new Set(droppableIndexes.map((idx) => idx.index_name))
      );
    }
  }

  function handleSelectIndex(indexName: string) {
    const newSelected = new Set(selectedIndexes);
    if (newSelected.has(indexName)) {
      newSelected.delete(indexName);
    } else {
      newSelected.add(indexName);
    }
    setSelectedIndexes(newSelected);
  }

  async function handleDropIndexes() {
    if (selectedIndexes.size === 0) return;

    const indexList = Array.from(selectedIndexes);
    const confirmed = await confirm({
      title: "Drop Indexes",
      message: `Drop ${indexList.length} index${
        indexList.length > 1 ? "es" : ""
      }? This may affect query performance.`,
      confirmText: "Drop",
      confirmButtonAppearance: "primary",
    });

    if (!confirmed) return;

    setDroppingIndexes(true);

    const res = await fetch(
      `/api/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
        table
      )}/schema`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ indexNames: indexList }),
      }
    );

    const result = await res.json();

    if (res.ok) {
      // Remove dropped indexes from schema
      if (schema && result.dropped.length > 0) {
        setSchema({
          ...schema,
          indexes: schema.indexes.filter(
            (idx) => !result.dropped.includes(idx.index_name)
          ),
        });
        setSelectedIndexes(new Set());
      }

      if (result.errors.length > 0) {
        await confirm({
          title: "Some indexes failed to drop",
          message: result.errors
            .map(
              (e: { name: string; error: string }) => `${e.name}: ${e.error}`
            )
            .join("\n"),
          confirmText: "OK",
          confirmButtonAppearance: "primary",
        });
      }
    } else {
      await confirm({
        title: "Error",
        message: result.error || "Failed to drop indexes",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
    }

    setDroppingIndexes(false);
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
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ marginBottom: 24 }}>
          <Button
            appearance="subtle"
            icon={<HiOutlineArrowLeft size={16} />}
            onClick={() => router.back()}
            style={{ marginBottom: 16 }}
          >
            Back to Database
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
                <HiOutlineTable
                  size={28}
                  style={{ color: tokens.colorBrandForeground1 }}
                />
              </div>
              <div>
                <Title2 style={{ marginBottom: 4 }}>{decodedTable}</Title2>
                <Caption1
                  style={{
                    color: tokens.colorNeutralForeground3,
                    display: "block",
                  }}
                >
                  Table Schema
                </Caption1>
              </div>
            </div>
            <Link
              href={`/app/connections/${id}/databases/${dbname}/tables/${table}`}
            >
              <Button appearance="primary">Browse Data</Button>
            </Link>
          </div>
        </div>

        {error ? (
          <Card style={{ padding: 32, textAlign: "center" }}>
            <Body1 style={{ color: tokens.colorPaletteRedForeground1 }}>
              {error}
            </Body1>
          </Card>
        ) : schema ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {/* Stats */}
            {schema.stats && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: 16,
                }}
              >
                <Card style={{ padding: 20 }}>
                  <Caption1
                    style={{
                      color: tokens.colorNeutralForeground3,
                      display: "block",
                      marginBottom: 4,
                    }}
                  >
                    Total Size
                  </Caption1>
                  <Title3>{schema.stats.total_size}</Title3>
                </Card>
                <Card style={{ padding: 20 }}>
                  <Caption1
                    style={{
                      color: tokens.colorNeutralForeground3,
                      display: "block",
                      marginBottom: 4,
                    }}
                  >
                    Table Size
                  </Caption1>
                  <Title3>{schema.stats.table_size}</Title3>
                </Card>
                <Card style={{ padding: 20 }}>
                  <Caption1
                    style={{
                      color: tokens.colorNeutralForeground3,
                      display: "block",
                      marginBottom: 4,
                    }}
                  >
                    Indexes Size
                  </Caption1>
                  <Title3>{schema.stats.indexes_size}</Title3>
                </Card>
                <Card style={{ padding: 20 }}>
                  <Caption1
                    style={{
                      color: tokens.colorNeutralForeground3,
                      display: "block",
                      marginBottom: 4,
                    }}
                  >
                    Estimated Rows
                  </Caption1>
                  <Title3>
                    {schema.stats.estimated_rows >= 0
                      ? schema.stats.estimated_rows.toLocaleString()
                      : "Unknown"}
                  </Title3>
                </Card>
              </div>
            )}

            {/* Columns */}
            <Card style={{ padding: 0, overflow: "hidden" }}>
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <HiOutlineDatabase
                  size={20}
                  style={{ color: tokens.colorBrandForeground1 }}
                />
                <Title3>Columns</Title3>
                <Caption1 style={{ color: tokens.colorNeutralForeground3 }}>
                  ({schema.columns.length})
                </Caption1>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 14,
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background: tokens.colorNeutralBackground3,
                        borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                      }}
                    >
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "left",
                          fontWeight: 600,
                        }}
                      >
                        Name
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "left",
                          fontWeight: 600,
                        }}
                      >
                        Type
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "left",
                          fontWeight: 600,
                        }}
                      >
                        Nullable
                      </th>
                      <th
                        style={{
                          padding: "12px 16px",
                          textAlign: "left",
                          fontWeight: 600,
                        }}
                      >
                        Default
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {schema.columns.map((col) => (
                      <tr
                        key={col.name}
                        style={{
                          borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                        }}
                      >
                        <td style={{ padding: "12px 16px" }}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <span style={{ fontWeight: 500 }}>{col.name}</span>
                            {schema.primaryKey.includes(col.name) && (
                              <span
                                title="Primary Key"
                                style={{
                                  color: tokens.colorBrandForeground1,
                                }}
                              >
                                🔑
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <code
                            style={{
                              background: tokens.colorNeutralBackground3,
                              padding: "2px 6px",
                              borderRadius: 4,
                              fontSize: 13,
                            }}
                          >
                            {formatColumnType(col)}
                          </code>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          {col.nullable === "YES" ? (
                            <span
                              style={{ color: tokens.colorNeutralForeground3 }}
                            >
                              Yes
                            </span>
                          ) : (
                            <span style={{ fontWeight: 500 }}>NOT NULL</span>
                          )}
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          {col.default_value ? (
                            <code
                              style={{
                                background: tokens.colorNeutralBackground3,
                                padding: "2px 6px",
                                borderRadius: 4,
                                fontSize: 13,
                              }}
                            >
                              {col.default_value}
                            </code>
                          ) : (
                            <span
                              style={{ color: tokens.colorNeutralForeground4 }}
                            >
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Indexes */}
            {schema.indexes.length > 0 && (
              <Card style={{ padding: 0, overflow: "hidden" }}>
                <div
                  style={{
                    padding: "16px 20px",
                    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 8 }}
                  >
                    <HiOutlineKey
                      size={20}
                      style={{ color: tokens.colorBrandForeground1 }}
                    />
                    <Title3>Indexes</Title3>
                    <Caption1 style={{ color: tokens.colorNeutralForeground3 }}>
                      ({schema.indexes.length})
                    </Caption1>
                  </div>
                  {someSelected && (
                    <Button
                      appearance="subtle"
                      icon={
                        droppingIndexes ? (
                          <Spinner size="tiny" />
                        ) : (
                          <HiOutlineTrash size={18} />
                        )
                      }
                      onClick={handleDropIndexes}
                      disabled={droppingIndexes}
                    >
                      Drop Selected ({selectedIndexes.size})
                    </Button>
                  )}
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: 14,
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          background: tokens.colorNeutralBackground3,
                          borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                        }}
                      >
                        <th
                          style={{
                            padding: "12px 16px",
                            textAlign: "left",
                            width: 40,
                          }}
                        >
                          <Checkbox
                            checked={
                              allDroppableSelected
                                ? true
                                : someSelected
                                ? "mixed"
                                : false
                            }
                            onChange={handleSelectAll}
                            disabled={droppableIndexes.length === 0}
                          />
                        </th>
                        <th
                          style={{
                            padding: "12px 16px",
                            textAlign: "left",
                            fontWeight: 600,
                          }}
                        >
                          Name
                        </th>
                        <th
                          style={{
                            padding: "12px 16px",
                            textAlign: "left",
                            fontWeight: 600,
                          }}
                        >
                          Columns
                        </th>
                        <th
                          style={{
                            padding: "12px 16px",
                            textAlign: "left",
                            fontWeight: 600,
                          }}
                        >
                          Properties
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {schema.indexes.map((idx) => (
                        <tr
                          key={idx.index_name}
                          style={{
                            borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                            background: selectedIndexes.has(idx.index_name)
                              ? tokens.colorNeutralBackground3
                              : undefined,
                          }}
                        >
                          <td style={{ padding: "12px 16px" }}>
                            <Checkbox
                              checked={selectedIndexes.has(idx.index_name)}
                              onChange={() => handleSelectIndex(idx.index_name)}
                              disabled={idx.is_primary}
                            />
                          </td>
                          <td style={{ padding: "12px 16px", fontWeight: 500 }}>
                            {idx.index_name}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            {Array.isArray(idx.columns)
                              ? idx.columns.join(", ")
                              : String(idx.columns)}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <div style={{ display: "flex", gap: 8 }}>
                              {idx.is_primary && (
                                <span
                                  style={{
                                    background: tokens.colorBrandBackground2,
                                    color: tokens.colorBrandForeground1,
                                    padding: "2px 8px",
                                    borderRadius: 4,
                                    fontSize: 12,
                                    fontWeight: 500,
                                  }}
                                >
                                  PRIMARY
                                </span>
                              )}
                              {idx.is_unique && !idx.is_primary && (
                                <span
                                  style={{
                                    background: tokens.colorNeutralBackground3,
                                    padding: "2px 8px",
                                    borderRadius: 4,
                                    fontSize: 12,
                                    fontWeight: 500,
                                  }}
                                >
                                  UNIQUE
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {/* Foreign Keys */}
            {schema.foreignKeys.length > 0 && (
              <Card style={{ padding: 0, overflow: "hidden" }}>
                <div
                  style={{
                    padding: "16px 20px",
                    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <HiOutlineLink
                    size={20}
                    style={{ color: tokens.colorBrandForeground1 }}
                  />
                  <Title3>Foreign Keys</Title3>
                  <Caption1 style={{ color: tokens.colorNeutralForeground3 }}>
                    ({schema.foreignKeys.length})
                  </Caption1>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: 14,
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          background: tokens.colorNeutralBackground3,
                          borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                        }}
                      >
                        <th
                          style={{
                            padding: "12px 16px",
                            textAlign: "left",
                            fontWeight: 600,
                          }}
                        >
                          Constraint
                        </th>
                        <th
                          style={{
                            padding: "12px 16px",
                            textAlign: "left",
                            fontWeight: 600,
                          }}
                        >
                          Column
                        </th>
                        <th
                          style={{
                            padding: "12px 16px",
                            textAlign: "left",
                            fontWeight: 600,
                          }}
                        >
                          References
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {schema.foreignKeys.map((fk, i) => (
                        <tr
                          key={i}
                          style={{
                            borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                          }}
                        >
                          <td style={{ padding: "12px 16px", fontWeight: 500 }}>
                            {fk.constraint_name}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            {fk.column_name}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <code
                              style={{
                                background: tokens.colorNeutralBackground3,
                                padding: "2px 6px",
                                borderRadius: 4,
                                fontSize: 13,
                              }}
                            >
                              {fk.foreign_schema}.{fk.foreign_table}.
                              {fk.foreign_column}
                            </code>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {/* Check Constraints */}
            {schema.checkConstraints.length > 0 && (
              <Card style={{ padding: 0, overflow: "hidden" }}>
                <div
                  style={{
                    padding: "16px 20px",
                    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Title3>Check Constraints</Title3>
                  <Caption1 style={{ color: tokens.colorNeutralForeground3 }}>
                    ({schema.checkConstraints.length})
                  </Caption1>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: 14,
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          background: tokens.colorNeutralBackground3,
                          borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                        }}
                      >
                        <th
                          style={{
                            padding: "12px 16px",
                            textAlign: "left",
                            fontWeight: 600,
                          }}
                        >
                          Constraint
                        </th>
                        <th
                          style={{
                            padding: "12px 16px",
                            textAlign: "left",
                            fontWeight: 600,
                          }}
                        >
                          Expression
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {schema.checkConstraints.map((cc) => (
                        <tr
                          key={cc.constraint_name}
                          style={{
                            borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                          }}
                        >
                          <td style={{ padding: "12px 16px", fontWeight: 500 }}>
                            {cc.constraint_name}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <code
                              style={{
                                background: tokens.colorNeutralBackground3,
                                padding: "2px 6px",
                                borderRadius: 4,
                                fontSize: 13,
                              }}
                            >
                              {cc.check_clause}
                            </code>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </div>
        ) : null}
        {confirmDialog}
      </div>
    </div>
  );
}
