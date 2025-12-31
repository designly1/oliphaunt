"use client";

export const dynamic = "force-dynamic";

import React, {
  useState,
  useEffect,
  use,
  useCallback,
  useRef,
  useMemo,
} from "react";
import { debounce } from "lodash-es";
import { Link } from "nextjs13-progress";
import { useRouter } from "nextjs13-progress";
import {
  Card,
  Button,
  Title2,
  Body1,
  Caption1,
  tokens,
  Spinner,
  Input,
  Select,
  Switch,
  Dialog,
  DialogSurface,
  DialogTitle,
  DialogBody,
  DialogActions,
  DialogContent,
  Menu,
  MenuTrigger,
  MenuPopover,
  MenuList,
  MenuItem,
  TabList,
  Tab,
  SelectTabEvent,
  SelectTabData,
} from "@fluentui/react-components";
import {
  HiOutlineArrowLeft,
  HiOutlineTable,
  HiOutlineTrash,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlinePlus,
  HiOutlineDownload,
  HiOutlineUpload,
  HiOutlineDocumentText,
  HiOutlineCode,
  HiOutlineDatabase,
  HiOutlineX,
} from "react-icons/hi";
import { useDialog } from "@/hooks/useDialog";
import Editor from "@monaco-editor/react";

interface Column {
  name: string;
  type: string;
  nullable: string;
  default_value: string | null;
  is_primary_key: boolean;
  enum_values?: string[];
}

interface TableData {
  rows: Record<string, unknown>[];
  columns: Column[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

import { formatUTCToLocal } from "@/lib/format";

export default function BrowsePage({
  params,
}: {
  params: Promise<{ id: string; dbname: string; table: string }>;
}) {
  const { id, dbname, table } = use(params);
  const decodedTable = decodeURIComponent(table);
  const router = useRouter();
  const { confirm, dialog: confirmDialog } = useDialog();

  const [data, setData] = useState<TableData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);

  // Sorting
  const [sortBy, setSortBy] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // Filtering
  const [filter, setFilter] = useState("");
  const [filterInput, setFilterInput] = useState("");

  // Editing
  const [editingRow, setEditingRow] = useState<number | null>(null);
  const [editValues, setEditValues] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [deletingRow, setDeletingRow] = useState<number | null>(null);
  const [savedRowIndex, setSavedRowIndex] = useState<number | null>(null);
  const [savedRowKey, setSavedRowKey] = useState(0);

  // Adding new row
  const [addingRow, setAddingRow] = useState(false);
  const [newRowValues, setNewRowValues] = useState<Record<string, unknown>>({});
  const [addingLoading, setAddingLoading] = useState(false);

  // Text/JSON modal
  const [textModalOpen, setTextModalOpen] = useState(false);
  const [textModalColumn, setTextModalColumn] = useState<string>("");
  const [textModalValue, setTextModalValue] = useState("");
  const [textModalTarget, setTextModalTarget] = useState<"edit" | "add">(
    "edit"
  );
  const [textModalIsJson, setTextModalIsJson] = useState(false);
  const [textModalJsonError, setTextModalJsonError] = useState<string | null>(
    null
  );
  const [textModalValidationAttempted, setTextModalValidationAttempted] =
    useState(false);
  const [textModalJsonValid, setTextModalJsonValid] = useState<boolean | null>(
    null
  );

  // Local time display setting
  const [showLocalTime, setShowLocalTime] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("showLocalTime");
      return saved === "true";
    }
    return false;
  });

  // Import CSV modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importTab, setImportTab] = useState<string>("upload");
  const [importContent, setImportContent] = useState("");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    success: boolean;
    inserted: number;
    total: number;
    errors?: string[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleTextModalDoneRef = useRef<(() => void) | undefined>(undefined);
  const editingRowRef = useRef<HTMLTableRowElement | null>(null);
  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const [buttonsMarginTop, setButtonsMarginTop] = useState(0);
  const saveEditRef = useRef<(() => Promise<void>) | null>(null);
  const saveNewRowRef = useRef<(() => Promise<void>) | null>(null);
  const cancelEditRef = useRef<(() => void) | null>(null);
  const cancelAddRowRef = useRef<(() => void) | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const params = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
    });
    if (sortBy) {
      params.set("sortBy", sortBy);
      params.set("sortDir", sortDir);
    }
    if (filter) {
      params.set("filter", filter);
    }

    const res = await fetch(
      `/api/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
        table
      )}?${params}`
    );

    if (res.ok) {
      const result = await res.json();
      setData(result);
    } else {
      const result = await res.json();
      setError(result.error || "Failed to load data");
    }
    setLoading(false);
  }, [id, dbname, table, page, limit, sortBy, sortDir, filter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  }, [loadData]);

  // Scroll to top when pagination changes
  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }, [page]);

  // Scroll editing row into view and align buttons
  useEffect(() => {
    if (editingRowRef.current && editingRow !== null) {
      const row = editingRowRef.current;
      const container = tableContainerRef.current;

      // Calculate row's offset from the top of the table container
      if (container) {
        const containerRect = container.getBoundingClientRect();
        const rowRect = row.getBoundingClientRect();
        // Position buttons to align with the row within the container
        const marginTop = rowRect.top - containerRect.top;
        setButtonsMarginTop(Math.max(0, marginTop));
      }

      // Scroll row into view
      row.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    } else if (addingRow) {
      setButtonsMarginTop(0);
    }
  }, [editingRow, addingRow]);

  function handleSort(column: string) {
    if (sortBy === column) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortDir("asc");
    }
    setPage(1);
  }

  // Debounced filter update (no useCallback for react-compiler testing)
  const debouncedSetFilter = useMemo(
    () =>
      debounce((value: string) => {
        setFilter(value);
        setPage(1);
      }, 300),
    []
  );

  // Update filter when input changes
  useEffect(() => {
    debouncedSetFilter(filterInput);
    return () => debouncedSetFilter.cancel();
  }, [filterInput, debouncedSetFilter]);

  // Highlight matching text in cell values
  function highlightMatch(text: string): React.ReactNode {
    if (!filter || !text) return text;

    const lowerText = text.toLowerCase();
    const lowerFilter = filter.toLowerCase();
    const index = lowerText.indexOf(lowerFilter);

    if (index === -1) return text;

    const before = text.slice(0, index);
    const match = text.slice(index, index + filter.length);
    const after = text.slice(index + filter.length);

    return (
      <>
        {before}
        <mark
          style={{
            background: tokens.colorPaletteYellowBackground2,
            color: tokens.colorNeutralForeground1,
            padding: "0 2px",
            borderRadius: 2,
          }}
        >
          {match}
        </mark>
        {after}
      </>
    );
  }

  function getPrimaryKey(): Column | null {
    return data?.columns.find((c) => c.is_primary_key) || null;
  }

  function startEdit(rowIndex: number) {
    if (!data) return;
    setEditingRow(rowIndex);
    setEditValues({ ...data.rows[rowIndex] });
  }

  function cancelEdit() {
    setEditingRow(null);
    setEditValues({});
  }

  async function saveEdit() {
    if (!data || editingRow === null) return;

    const pk = getPrimaryKey();
    if (!pk) {
      await confirm({
        title: "Cannot Edit",
        message: "This table has no primary key. Editing is not supported.",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
      return;
    }

    setSaving(true);

    const originalRow = data.rows[editingRow];
    const updates: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(editValues)) {
      if (value !== originalRow[key]) {
        updates[key] = value;
      }
    }

    if (Object.keys(updates).length === 0) {
      cancelEdit();
      setSaving(false);
      return;
    }

    const res = await fetch(
      `/api/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
        table
      )}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          primaryKey: pk.name,
          primaryKeyValue: originalRow[pk.name],
          updates,
        }),
      }
    );

    if (res.ok) {
      const result = await res.json();
      const newRows = [...data.rows];
      newRows[editingRow] = result.row;
      setData({ ...data, rows: newRows });
      const savedRow = editingRow;
      cancelEdit();
      // Trigger green flash animation with new key to force remount
      setSavedRowKey((k) => k + 1);
      setSavedRowIndex(savedRow);
      setTimeout(() => setSavedRowIndex(null), 1500);
    } else {
      const result = await res.json();
      await confirm({
        title: "Error",
        message: result.error || "Failed to save changes",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
    }

    setSaving(false);
  }

  async function handleDelete(rowIndex: number) {
    if (!data) return;

    const pk = getPrimaryKey();
    if (!pk) {
      await confirm({
        title: "Cannot Delete",
        message: "This table has no primary key. Deleting is not supported.",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
      return;
    }

    const row = data.rows[rowIndex];
    const pkValue = row[pk.name];

    const confirmed = await confirm({
      title: "Delete Row",
      message: `Delete row with ${pk.name} = ${pkValue}? This action cannot be undone.`,
      confirmText: "Delete",
      confirmButtonAppearance: "primary",
    });

    if (!confirmed) return;

    setDeletingRow(rowIndex);

    const res = await fetch(
      `/api/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
        table
      )}`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          primaryKey: pk.name,
          primaryKeyValue: pkValue,
        }),
      }
    );

    if (res.ok) {
      await loadData();
    } else {
      const result = await res.json();
      await confirm({
        title: "Error",
        message: result.error || "Failed to delete row",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
    }

    setDeletingRow(null);
  }

  function startAddRow() {
    if (!data) return;
    setAddingRow(true);
    // Initialize with empty values for all columns
    const initialValues: Record<string, unknown> = {};
    for (const col of data.columns) {
      initialValues[col.name] = "";
    }
    setNewRowValues(initialValues);
  }

  function cancelAddRow() {
    setAddingRow(false);
    setNewRowValues({});
  }

  async function saveNewRow() {
    if (!data) return;

    setAddingLoading(true);

    const res = await fetch(
      `/api/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
        table
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: newRowValues }),
      }
    );

    if (res.ok) {
      await loadData();
      cancelAddRow();
    } else {
      const result = await res.json();
      await confirm({
        title: "Error",
        message: result.error || "Failed to add row",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
    }

    setAddingLoading(false);
  }

  // Update refs to always point to latest save/cancel functions
  useEffect(() => {
    saveEditRef.current = saveEdit;
    saveNewRowRef.current = saveNewRow;
    cancelEditRef.current = cancelEdit;
    cancelAddRowRef.current = cancelAddRow;
  });

  // Global keyboard shortcuts: Cmd+Enter or Cmd+S to save, Escape to cancel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check for Escape to cancel
      if (e.key === "Escape") {
        if (editingRow !== null && cancelEditRef.current) {
          e.preventDefault();
          cancelEditRef.current();
          return;
        } else if (addingRow && cancelAddRowRef.current) {
          e.preventDefault();
          cancelAddRowRef.current();
          return;
        }
      }

      // Check for Cmd+Enter or Cmd+S (or Ctrl+Enter/Ctrl+S on Windows/Linux)
      const isSaveShortcut =
        (e.metaKey || e.ctrlKey) &&
        (e.key === "Enter" || e.key === "s" || e.key === "S");

      if (isSaveShortcut) {
        // Don't trigger if we're in a text input/textarea (let normal save behavior work)
        const target = e.target as HTMLElement;
        if (
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable
        ) {
          // Only prevent default if we're going to handle it
          if (editingRow !== null || addingRow) {
            e.preventDefault();
          } else {
            return; // Let browser handle it
          }
        } else {
          e.preventDefault();
        }

        // Save based on current state
        if (editingRow !== null && !saving && saveEditRef.current) {
          saveEditRef.current();
        } else if (addingRow && !addingLoading && saveNewRowRef.current) {
          saveNewRowRef.current();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editingRow, addingRow, saving, addingLoading]);

  function isTextOrJsonType(type: string): boolean {
    const lowerType = type.toLowerCase();
    // Only allow text and json/jsonb types
    return lowerType === "text" || lowerType.includes("json");
  }

  function isJsonType(type: string): boolean {
    return ["json", "jsonb"].some((t) => type.toLowerCase().includes(t));
  }

  function formatValueForDisplay(value: unknown, columnType: string): string {
    if (value === null || value === undefined) return "";

    // Handle objects (including JSON objects)
    if (typeof value === "object") {
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }

    // Handle strings
    if (typeof value === "string") {
      // If it's a JSON type and looks like JSON, try to format it
      if (isJsonType(columnType)) {
        try {
          const parsed = JSON.parse(value);
          return JSON.stringify(parsed);
        } catch {
          return value;
        }
      }
      return value;
    }

    return String(value);
  }

  function isEnumType(col: Column): boolean {
    return col.enum_values !== undefined && col.enum_values.length > 0;
  }

  function isBooleanType(type: string): boolean {
    return type.toLowerCase() === "boolean" || type.toLowerCase() === "bool";
  }

  function openTextModal(
    column: string,
    value: unknown,
    target: "edit" | "add",
    columnType: string
  ) {
    const isJson = isJsonType(columnType);
    setTextModalIsJson(isJson);
    setTextModalColumn(column);

    let formattedValue = "";
    if (value === null || value === undefined) {
      formattedValue = isJson ? "{}" : "";
    } else if (typeof value === "object") {
      formattedValue = JSON.stringify(value, null, 2);
    } else if (isJson && typeof value === "string") {
      // Try to parse and format JSON string
      try {
        formattedValue = JSON.stringify(JSON.parse(value), null, 2);
      } catch {
        formattedValue = value;
      }
    } else {
      formattedValue = String(value);
    }

    setTextModalValue(formattedValue);
    setTextModalTarget(target);
    setTextModalJsonError(null);
    setTextModalValidationAttempted(false);
    // Set initial JSON validity
    if (isJson) {
      const error = validateJsonValue(formattedValue);
      setTextModalJsonValid(error === null);
    } else {
      setTextModalJsonValid(null);
    }
    setTextModalOpen(true);
  }

  function validateJsonValue(value: string): string | null {
    if (!value.trim()) return null; // Empty is OK
    try {
      JSON.parse(value);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Invalid JSON";
    }
  }

  function handleTextModalChange(value: string | undefined) {
    const newValue = value || "";
    setTextModalValue(newValue);
    // Clear error when user starts typing again
    if (textModalValidationAttempted) {
      setTextModalJsonError(null);
      setTextModalValidationAttempted(false);
    }
    // Validate JSON in real-time for indicator
    if (textModalIsJson) {
      const error = validateJsonValue(newValue);
      setTextModalJsonValid(error === null);
    } else {
      setTextModalJsonValid(null);
    }
  }

  function handleTextModalDone() {
    // Validate JSON if it's a JSON field
    if (textModalIsJson) {
      const error = validateJsonValue(textModalValue);
      setTextModalValidationAttempted(true);
      if (error) {
        setTextModalJsonError(error);
        return; // Don't save if validation fails
      }
    }

    if (textModalTarget === "edit") {
      setEditValues({
        ...editValues,
        [textModalColumn]: textModalValue || null,
      });
    } else {
      setNewRowValues({
        ...newRowValues,
        [textModalColumn]: textModalValue || null,
      });
    }
    setTextModalOpen(false);
  }

  // Keep ref updated with latest function
  useEffect(() => {
    handleTextModalDoneRef.current = handleTextModalDone;
  });

  // Export handlers
  async function handleExport(format: "csv" | "json" | "sql") {
    const url = `/api/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
      table
    )}/export?format=${format}`;

    // Trigger download by opening in new window
    window.open(url, "_blank");
  }

  // Import handlers
  function openImportModal() {
    setImportModalOpen(true);
    setImportTab("upload");
    setImportContent("");
    setImportFile(null);
    setImportResult(null);
  }

  function handleImportTabSelect(_: SelectTabEvent, data: SelectTabData) {
    setImportTab(data.value as string);
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      setImportFile(file);
      // Read file content for preview
      const reader = new FileReader();
      reader.onload = (evt) => {
        const content = evt.target?.result as string;
        setImportContent(content);
      };
      reader.readAsText(file);
    }
  }

  async function handleImport() {
    if (!importContent.trim()) {
      await confirm({
        title: "Error",
        message: "No CSV content to import",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
      return;
    }

    setImporting(true);
    setImportResult(null);

    const res = await fetch(
      `/api/connections/${id}/databases/${dbname}/tables/${encodeURIComponent(
        table
      )}/import`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: importContent }),
      }
    );

    const result = await res.json();

    if (res.ok) {
      setImportResult(result);
      // Reload table data
      await loadData();
    } else {
      await confirm({
        title: "Import Error",
        message: result.error || "Failed to import CSV",
        confirmText: "OK",
        confirmButtonAppearance: "primary",
      });
    }

    setImporting(false);
  }

  function getPreviewRows(): { headers: string[]; rows: string[][] } {
    if (!importContent.trim()) return { headers: [], rows: [] };

    const lines = importContent
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .split("\n");
    const nonEmpty = lines.filter((l) => l.trim());

    if (nonEmpty.length === 0) return { headers: [], rows: [] };

    const headers = nonEmpty[0]
      .split(",")
      .map((h) => h.replace(/^"|"$/g, "").trim());
    const rows = nonEmpty
      .slice(1, 6)
      .map((line) =>
        line.split(",").map((v) => v.replace(/^"|"$/g, "").trim())
      );

    return { headers, rows };
  }

  function formatCellValue(value: unknown, columnType?: string): string {
    if (value === null) return "NULL";
    if (value === undefined) return "";

    // Handle Date objects directly (node-postgres returns these for timestamp columns)
    if (value instanceof Date) {
      if (showLocalTime) {
        return value.toLocaleString();
      }
      return value.toISOString();
    }

    // Handle other objects (like JSON)
    if (typeof value === "object") return JSON.stringify(value);

    const strValue = String(value);

    // Check if it's a timestamp/date string and convert to local time
    if (showLocalTime) {
      const isTimestampType =
        columnType &&
        (columnType.toLowerCase().includes("timestamp") ||
          columnType.toLowerCase().includes("date") ||
          columnType.toLowerCase().includes("time"));

      if (isTimestampType || /^\d{4}-\d{2}-\d{2}/.test(strValue)) {
        try {
          // Treat timestamp as UTC if no timezone info present
          const hasTimezone = /Z|[+-]\d{2}:\d{2}/.test(strValue);
          const utcDate = hasTimezone
            ? new Date(strValue)
            : new Date(strValue + "Z");

          return formatUTCToLocal(utcDate);
        } catch {
          // fall through
        }
      }
    }

    // Truncate text fields to 20 characters
    if (columnType) {
      const lowerType = columnType.toLowerCase();
      const isTextType =
        lowerType === "text" ||
        lowerType.includes("varchar") ||
        lowerType.includes("char") ||
        lowerType.includes("string");

      if (isTextType && strValue.length > 20) {
        return strValue.slice(0, 20) + "...";
      }
    }

    return strValue;
  }

  function toggleShowLocalTime() {
    const newValue = !showLocalTime;
    setShowLocalTime(newValue);
    localStorage.setItem("showLocalTime", String(newValue));
  }

  if (loading && !data) {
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
      <div style={{ maxWidth: 2400, margin: "0 auto" }}>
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
                  {data?.total ?? 0} row{data?.total !== 1 ? "s" : ""}
                </Caption1>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <Button
                appearance={showLocalTime ? "primary" : "secondary"}
                onClick={toggleShowLocalTime}
              >
                {showLocalTime ? "Show UTC" : "Show Local Time"}
              </Button>
              <Link
                href={`/app/connections/${id}/databases/${dbname}/tables/${table}/schema`}
              >
                <Button appearance="secondary">View Schema</Button>
              </Link>
            </div>
          </div>
        </div>

        {error ? (
          <Card style={{ padding: 32, textAlign: "center" }}>
            <Body1 style={{ color: tokens.colorPaletteRedForeground1 }}>
              {error}
            </Body1>
          </Card>
        ) : (
          <>
            {/* Filter and Controls */}
            <Card style={{ padding: 16, marginBottom: 16 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 16,
                }}
              >
                <Input
                  placeholder="Filter rows..."
                  value={filterInput}
                  onChange={(_, d) => setFilterInput(d.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setFilter("");
                      setFilterInput("");
                    }
                  }}
                  style={{ maxWidth: 200 }}
                  contentAfter={
                    filterInput ? (
                      <HiOutlineX
                        size={16}
                        style={{ cursor: "pointer", opacity: 0.6 }}
                        onClick={() => {
                          setFilter("");
                          setFilterInput("");
                        }}
                      />
                    ) : undefined
                  }
                />
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <Caption1>Rows per page:</Caption1>
                  <Select
                    value={limit.toString()}
                    onChange={(_, d) => {
                      setLimit(parseInt(d.value));
                      setPage(1);
                    }}
                  >
                    <option value="25">25</option>
                    <option value="50">50</option>
                    <option value="100">100</option>
                    <option value="250">250</option>
                  </Select>
                  <Button
                    appearance="primary"
                    icon={<HiOutlinePlus size={16} />}
                    onClick={startAddRow}
                    disabled={addingRow}
                  >
                    Add Row
                  </Button>
                  <Menu>
                    <MenuTrigger disableButtonEnhancement>
                      <Button
                        appearance="secondary"
                        icon={<HiOutlineDownload size={16} />}
                      >
                        Export
                      </Button>
                    </MenuTrigger>
                    <MenuPopover>
                      <MenuList>
                        <MenuItem
                          icon={<HiOutlineDocumentText size={16} />}
                          onClick={() => handleExport("csv")}
                        >
                          Export as CSV
                        </MenuItem>
                        <MenuItem
                          icon={<HiOutlineCode size={16} />}
                          onClick={() => handleExport("json")}
                        >
                          Export as JSON
                        </MenuItem>
                        <MenuItem
                          icon={<HiOutlineDatabase size={16} />}
                          onClick={() => handleExport("sql")}
                        >
                          Export as SQL
                        </MenuItem>
                      </MenuList>
                    </MenuPopover>
                  </Menu>
                  <Button
                    appearance="secondary"
                    icon={<HiOutlineUpload size={16} />}
                    onClick={openImportModal}
                  >
                    Import CSV
                  </Button>
                </div>
              </div>
            </Card>

            {/* Data Table */}
            <Card
              style={{
                padding: 0,
                marginBottom: 16,
              }}
            >
              <div
                ref={tableContainerRef}
                style={{ display: "flex", position: "relative" }}
              >
                <div
                  style={{
                    overflowX: "auto",
                    borderRadius: 8,
                    flex: 1,
                  }}
                >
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
                        {data?.columns.map((col) => (
                          <th
                            key={col.name}
                            onClick={() => handleSort(col.name)}
                            style={{
                              padding: "12px 16px",
                              textAlign: "left",
                              fontWeight: 600,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                              userSelect: "none",
                            }}
                          >
                            {col.name}
                            {col.is_primary_key && (
                              <span
                                style={{
                                  marginLeft: 4,
                                  color: tokens.colorBrandForeground1,
                                }}
                              >
                                🔑
                              </span>
                            )}
                            {sortBy === col.name && (
                              <span style={{ marginLeft: 4 }}>
                                {sortDir === "asc" ? "↑" : "↓"}
                              </span>
                            )}
                          </th>
                        ))}
                        <th
                          style={{
                            padding: "12px 16px",
                            textAlign: "center",
                            fontWeight: 600,
                            width: 120,
                            position: "sticky",
                            right: 0,
                            background: tokens.colorNeutralBackground3,
                          }}
                        >
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Add New Row Form */}
                      {addingRow && data && (
                        <>
                          <tr
                            style={{
                              borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                              background: tokens.colorBrandBackground2,
                            }}
                          >
                            {data.columns.map((col) => (
                              <td
                                key={col.name}
                                style={{
                                  padding: "8px 16px",
                                  maxWidth: 300,
                                }}
                              >
                                {isTextOrJsonType(col.type) ? (
                                  <Button
                                    size="small"
                                    appearance="subtle"
                                    onClick={() =>
                                      openTextModal(
                                        col.name,
                                        newRowValues[col.name],
                                        "add",
                                        col.type
                                      )
                                    }
                                    style={{
                                      width: "100%",
                                      justifyContent: "flex-start",
                                      fontFamily: "monospace",
                                      fontSize: 12,
                                    }}
                                    disabled={
                                      col.default_value?.includes("nextval") ||
                                      false
                                    }
                                  >
                                    {newRowValues[col.name] !== null &&
                                    newRowValues[col.name] !== undefined &&
                                    newRowValues[col.name] !== ""
                                      ? (() => {
                                          const displayValue =
                                            formatValueForDisplay(
                                              newRowValues[col.name],
                                              col.type
                                            );
                                          return (
                                            displayValue.slice(0, 30) +
                                            (displayValue.length > 30
                                              ? "..."
                                              : "")
                                          );
                                        })()
                                      : "(click to edit)"}
                                  </Button>
                                ) : isBooleanType(col.type) ? (
                                  <Switch
                                    checked={
                                      newRowValues[col.name] === true ||
                                      newRowValues[col.name] === "true" ||
                                      String(
                                        newRowValues[col.name]
                                      ).toLowerCase() === "true"
                                    }
                                    onChange={(_, d) =>
                                      setNewRowValues({
                                        ...newRowValues,
                                        [col.name]: d.checked,
                                      })
                                    }
                                    disabled={
                                      col.default_value?.includes("nextval") ||
                                      false
                                    }
                                  />
                                ) : isEnumType(col) ? (
                                  <Select
                                    value={
                                      newRowValues[col.name]
                                        ? String(newRowValues[col.name])
                                        : col.nullable === "YES"
                                        ? ""
                                        : col.enum_values?.[0] || ""
                                    }
                                    onChange={(_, d) =>
                                      setNewRowValues({
                                        ...newRowValues,
                                        [col.name]: d.value || null,
                                      })
                                    }
                                    style={{ width: "100%" }}
                                    disabled={
                                      col.default_value?.includes("nextval") ||
                                      false
                                    }
                                  >
                                    {col.nullable === "YES" && (
                                      <option value="">NULL</option>
                                    )}
                                    {col.enum_values?.map((val) => (
                                      <option key={val} value={val}>
                                        {val}
                                      </option>
                                    ))}
                                  </Select>
                                ) : (
                                  <Input
                                    size="small"
                                    placeholder={
                                      col.default_value
                                        ? `Default: ${col.default_value}`
                                        : col.nullable === "YES"
                                        ? "NULL"
                                        : "Required"
                                    }
                                    value={String(newRowValues[col.name] ?? "")}
                                    onChange={(_, d) =>
                                      setNewRowValues({
                                        ...newRowValues,
                                        [col.name]: d.value,
                                      })
                                    }
                                    style={{ width: "100%" }}
                                    disabled={
                                      col.default_value?.includes("nextval") ||
                                      false
                                    }
                                  />
                                )}
                              </td>
                            ))}
                            <td
                              style={{
                                padding: "8px 16px",
                                textAlign: "center",
                                position: "sticky",
                                right: 0,
                                background: tokens.colorBrandBackground2,
                              }}
                            />
                          </tr>
                        </>
                      )}
                      {data?.rows.map((row, rowIndex) => (
                        <React.Fragment
                          key={
                            savedRowIndex === rowIndex
                              ? `${rowIndex}-saved-${savedRowKey}`
                              : rowIndex
                          }
                        >
                          <tr
                            ref={editingRow === rowIndex ? editingRowRef : null}
                            className={
                              savedRowIndex === rowIndex
                                ? "row-saved"
                                : undefined
                            }
                            onClick={(e) => {
                              // Don't start edit if already editing, or if clicking on buttons/inputs/links
                              if (
                                editingRow === rowIndex ||
                                (e.target as HTMLElement).closest("button") ||
                                (e.target as HTMLElement).closest("input") ||
                                (e.target as HTMLElement).closest("select") ||
                                (e.target as HTMLElement).closest("a")
                              ) {
                                return;
                              }
                              startEdit(rowIndex);
                            }}
                            style={{
                              borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                              background:
                                savedRowIndex === rowIndex
                                  ? undefined // Let CSS animation handle it
                                  : editingRow === rowIndex
                                  ? tokens.colorNeutralBackground1Hover
                                  : undefined,
                              cursor:
                                editingRow === rowIndex ? "default" : "pointer",
                            }}
                            onMouseEnter={(e) => {
                              if (
                                editingRow !== rowIndex &&
                                savedRowIndex !== rowIndex
                              ) {
                                e.currentTarget.style.background =
                                  tokens.colorNeutralBackground3;
                              }
                            }}
                            onMouseLeave={(e) => {
                              if (
                                editingRow !== rowIndex &&
                                savedRowIndex !== rowIndex
                              ) {
                                e.currentTarget.style.background =
                                  "transparent";
                              }
                            }}
                          >
                            {data.columns.map((col) => (
                              <td
                                key={col.name}
                                style={{
                                  padding: "8px 16px",
                                  maxWidth: 300,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                }}
                              >
                                {editingRow === rowIndex &&
                                !col.is_primary_key ? (
                                  isTextOrJsonType(col.type) ? (
                                    <Button
                                      size="small"
                                      appearance="subtle"
                                      onClick={() =>
                                        openTextModal(
                                          col.name,
                                          editValues[col.name],
                                          "edit",
                                          col.type
                                        )
                                      }
                                      style={{
                                        width: "100%",
                                        justifyContent: "flex-start",
                                        fontFamily: "monospace",
                                        fontSize: 12,
                                      }}
                                    >
                                      {editValues[col.name] !== null &&
                                      editValues[col.name] !== undefined
                                        ? (() => {
                                            const displayValue =
                                              formatValueForDisplay(
                                                editValues[col.name],
                                                col.type
                                              );
                                            return (
                                              displayValue.slice(0, 30) +
                                              (displayValue.length > 30
                                                ? "..."
                                                : "")
                                            );
                                          })()
                                        : "(click to edit)"}
                                    </Button>
                                  ) : isBooleanType(col.type) ? (
                                    <Switch
                                      checked={
                                        editValues[col.name] === true ||
                                        editValues[col.name] === "true" ||
                                        String(
                                          editValues[col.name] ?? ""
                                        ).toLowerCase() === "true"
                                      }
                                      onChange={(_, d) =>
                                        setEditValues({
                                          ...editValues,
                                          [col.name]: d.checked,
                                        })
                                      }
                                    />
                                  ) : isEnumType(col) ? (
                                    <Select
                                      value={
                                        editValues[col.name] === null
                                          ? ""
                                          : String(editValues[col.name] ?? "")
                                      }
                                      onChange={(_, d) =>
                                        setEditValues({
                                          ...editValues,
                                          [col.name]: d.value || null,
                                        })
                                      }
                                      style={{ width: "100%" }}
                                    >
                                      {col.nullable === "YES" && (
                                        <option value="">NULL</option>
                                      )}
                                      {col.enum_values?.map((val) => (
                                        <option key={val} value={val}>
                                          {val}
                                        </option>
                                      ))}
                                    </Select>
                                  ) : (
                                    <Input
                                      size="small"
                                      value={
                                        editValues[col.name] === null
                                          ? ""
                                          : String(editValues[col.name] ?? "")
                                      }
                                      onChange={(_, d) =>
                                        setEditValues({
                                          ...editValues,
                                          [col.name]: d.value || null,
                                        })
                                      }
                                      style={{ width: "100%" }}
                                    />
                                  )
                                ) : (
                                  <span
                                    style={{
                                      color:
                                        row[col.name] === null
                                          ? tokens.colorNeutralForeground4
                                          : undefined,
                                      fontStyle:
                                        row[col.name] === null
                                          ? "italic"
                                          : undefined,
                                    }}
                                  >
                                    {highlightMatch(
                                      formatCellValue(row[col.name], col.type)
                                    )}
                                  </span>
                                )}
                              </td>
                            ))}
                            <td
                              style={{
                                padding: "8px 16px",
                                textAlign: "center",
                                whiteSpace: "nowrap",
                                position: "sticky",
                                right: 0,
                                background:
                                  editingRow === rowIndex
                                    ? tokens.colorNeutralBackground1Hover
                                    : tokens.colorNeutralBackground1,
                              }}
                            >
                              {editingRow === rowIndex ? null : (
                                <div
                                  style={{
                                    display: "flex",
                                    gap: 4,
                                    justifyContent: "center",
                                  }}
                                >
                                  <Button
                                    size="small"
                                    appearance="subtle"
                                    icon={
                                      deletingRow === rowIndex ? (
                                        <Spinner size="tiny" />
                                      ) : (
                                        <HiOutlineTrash size={18} />
                                      )
                                    }
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDelete(rowIndex);
                                    }}
                                    disabled={deletingRow === rowIndex}
                                  />
                                </div>
                              )}
                            </td>
                          </tr>
                        </React.Fragment>
                      ))}
                      {data?.rows.length === 0 && (
                        <tr>
                          <td
                            colSpan={(data?.columns.length ?? 0) + 1}
                            style={{
                              padding: 32,
                              textAlign: "center",
                              color: tokens.colorNeutralForeground3,
                            }}
                          >
                            No rows found
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {/* Buttons in Right Gutter - aligned with editing row */}
                {(addingRow || editingRow !== null) && (
                  <div
                    style={{
                      width: 160,
                      height: "fit-content",
                      padding: "12px 16px",
                      marginTop: buttonsMarginTop,
                      background: tokens.colorNeutralBackground1,
                      borderLeft: `1px solid ${tokens.colorNeutralStroke2}`,
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      alignItems: "stretch",
                      justifyContent: "flex-start",
                      zIndex: 10,
                      flexShrink: 0,
                      alignSelf: "flex-start",
                      transition: "margin-top 0.2s ease-out",
                    }}
                  >
                    {addingRow && (
                      <>
                        <Button
                          appearance="outline"
                          icon={
                            addingLoading ? <Spinner size="tiny" /> : undefined
                          }
                          onClick={cancelAddRow}
                          disabled={addingLoading}
                        >
                          <span
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            Cancel
                            <span
                              style={{
                                fontSize: 11,
                                opacity: 0.7,
                                fontFamily: "monospace",
                                marginLeft: 4,
                              }}
                            >
                              ESC
                            </span>
                          </span>
                        </Button>
                        <Button
                          appearance="primary"
                          icon={
                            addingLoading ? <Spinner size="tiny" /> : undefined
                          }
                          onClick={saveNewRow}
                          disabled={addingLoading}
                        >
                          <span
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            Save
                            <span
                              style={{
                                fontSize: 11,
                                opacity: 0.7,
                                fontFamily: "monospace",
                                marginLeft: 4,
                              }}
                            >
                              ⌘S
                            </span>
                          </span>
                        </Button>
                      </>
                    )}
                    {editingRow !== null && (
                      <>
                        <Button
                          appearance="outline"
                          icon={saving ? <Spinner size="tiny" /> : undefined}
                          onClick={cancelEdit}
                          disabled={saving}
                        >
                          <span
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            Cancel
                            <span
                              style={{
                                fontSize: 11,
                                opacity: 0.7,
                                fontFamily: "monospace",
                                marginLeft: 4,
                              }}
                            >
                              ESC
                            </span>
                          </span>
                        </Button>
                        <Button
                          appearance="primary"
                          icon={saving ? <Spinner size="tiny" /> : undefined}
                          onClick={saveEdit}
                          disabled={saving}
                        >
                          <span
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            Save
                            <span
                              style={{
                                fontSize: 11,
                                opacity: 0.7,
                                fontFamily: "monospace",
                                marginLeft: 4,
                              }}
                            >
                              ⌘S
                            </span>
                          </span>
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </Card>

            {/* Pagination */}
            {data && data.totalPages > 1 && (
              <Card style={{ padding: 16 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Caption1 style={{ color: tokens.colorNeutralForeground3 }}>
                    Showing {(page - 1) * limit + 1} to{" "}
                    {Math.min(page * limit, data.total)} of {data.total} rows
                  </Caption1>
                  <div
                    style={{ display: "flex", gap: 8, alignItems: "center" }}
                  >
                    <Button
                      appearance="subtle"
                      icon={<HiOutlineChevronLeft size={16} />}
                      onClick={() => setPage(page - 1)}
                      disabled={page <= 1 || loading}
                    />
                    <Caption1>
                      Page {page} of {data.totalPages}
                    </Caption1>
                    <Button
                      appearance="subtle"
                      icon={<HiOutlineChevronRight size={16} />}
                      onClick={() => setPage(page + 1)}
                      disabled={page >= data.totalPages || loading}
                    />
                  </div>
                </div>
              </Card>
            )}
          </>
        )}

        {confirmDialog}

        {/* Text/JSON Editor Modal */}
        <Dialog
          open={textModalOpen}
          onOpenChange={(_, data) => {
            if (!data.open) setTextModalOpen(false);
          }}
        >
          <DialogSurface style={{ maxWidth: 800, width: "90vw" }}>
            <DialogBody>
              <DialogTitle>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <span>Edit {textModalColumn}</span>
                  {textModalIsJson && (
                    <>
                      <Caption1
                        style={{
                          color: tokens.colorNeutralForeground3,
                        }}
                      >
                        (JSON)
                      </Caption1>
                      {textModalJsonValid !== null && (
                        <div
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: "50%",
                            backgroundColor: textModalJsonValid
                              ? tokens.colorPaletteGreenForeground1
                              : tokens.colorPaletteRedForeground1,
                            boxShadow: textModalJsonValid
                              ? `0 0 8px ${tokens.colorPaletteGreenForeground1}`
                              : `0 0 8px ${tokens.colorPaletteRedForeground1}`,
                          }}
                          title={
                            textModalJsonValid ? "Valid JSON" : "Invalid JSON"
                          }
                        />
                      )}
                    </>
                  )}
                </div>
              </DialogTitle>
              <DialogContent style={{ padding: "16px 0" }}>
                <div
                  style={{
                    border: `1px solid ${
                      textModalValidationAttempted && textModalJsonError
                        ? tokens.colorPaletteRedBorder1
                        : tokens.colorNeutralStroke1
                    }`,
                    borderRadius: 4,
                    overflow: "hidden",
                  }}
                >
                  <Editor
                    height="400px"
                    language={textModalIsJson ? "json" : "plaintext"}
                    value={textModalValue}
                    onChange={handleTextModalChange}
                    theme="vs-dark"
                    options={{
                      minimap: { enabled: false },
                      fontSize: 14,
                      lineNumbers: "on",
                      scrollBeyondLastLine: false,
                      wordWrap: "on",
                      formatOnPaste: true,
                      formatOnType: textModalIsJson,
                      tabSize: 2,
                    }}
                    onMount={(editor, monaco) => {
                      editor.addCommand(
                        monaco.KeyMod.Shift | monaco.KeyCode.Enter,
                        () => {
                          handleTextModalDoneRef.current?.();
                        }
                      );
                    }}
                  />
                </div>
                {textModalIsJson && (
                  <Button
                    appearance="subtle"
                    size="small"
                    style={{ marginTop: 8 }}
                    onClick={() => {
                      try {
                        const formatted = JSON.stringify(
                          JSON.parse(textModalValue),
                          null,
                          2
                        );
                        setTextModalValue(formatted);
                        setTextModalJsonError(null);
                        setTextModalValidationAttempted(false);
                        setTextModalJsonValid(true);
                      } catch {
                        // Invalid JSON, ignore
                        setTextModalJsonValid(false);
                      }
                    }}
                  >
                    Format JSON
                  </Button>
                )}
              </DialogContent>
              {textModalValidationAttempted && textModalJsonError && (
                <Body1
                  style={{
                    color: tokens.colorPaletteRedForeground1,
                    padding: "0 24px 16px",
                    fontSize: 13,
                  }}
                >
                  {textModalJsonError}
                </Body1>
              )}
              <DialogActions>
                <Button
                  appearance="secondary"
                  onClick={() => setTextModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  appearance="primary"
                  onClick={handleTextModalDone}
                  disabled={
                    textModalIsJson &&
                    textModalValidationAttempted &&
                    textModalJsonError !== null
                  }
                >
                  Done
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>

        {/* Import CSV Modal */}
        <Dialog
          open={importModalOpen}
          onOpenChange={(_, data) => {
            if (!data.open) setImportModalOpen(false);
          }}
        >
          <DialogSurface style={{ maxWidth: 800, width: "90vw" }}>
            <DialogBody>
              <DialogTitle>Import CSV</DialogTitle>
              <DialogContent style={{ padding: "16px 0" }}>
                <TabList
                  selectedValue={importTab}
                  onTabSelect={handleImportTabSelect}
                  style={{ marginBottom: 16 }}
                >
                  <Tab value="upload" icon={<HiOutlineUpload size={16} />}>
                    Upload File
                  </Tab>
                  <Tab value="paste" icon={<HiOutlineDocumentText size={16} />}>
                    Paste Content
                  </Tab>
                </TabList>

                {importTab === "upload" ? (
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleFileSelect}
                      style={{ display: "none" }}
                    />
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        border: `2px dashed ${tokens.colorNeutralStroke1}`,
                        borderRadius: 8,
                        padding: 32,
                        textAlign: "center",
                        cursor: "pointer",
                        background: tokens.colorNeutralBackground3,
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
                        {importFile
                          ? importFile.name
                          : "Click to select a CSV file"}
                      </Body1>
                    </div>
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
                      language="plaintext"
                      value={importContent}
                      onChange={(v) => setImportContent(v || "")}
                      theme="vs-dark"
                      options={{
                        minimap: { enabled: false },
                        fontSize: 13,
                        lineNumbers: "on",
                        scrollBeyondLastLine: false,
                        wordWrap: "on",
                      }}
                    />
                  </div>
                )}

                {/* Preview */}
                {importContent && (
                  <div style={{ marginTop: 16 }}>
                    <Caption1
                      style={{
                        color: tokens.colorNeutralForeground3,
                        marginBottom: 8,
                        display: "block",
                      }}
                    >
                      Preview (first 5 rows):
                    </Caption1>
                    <div
                      style={{
                        overflowX: "auto",
                        border: `1px solid ${tokens.colorNeutralStroke2}`,
                        borderRadius: 4,
                      }}
                    >
                      <table
                        style={{
                          width: "100%",
                          borderCollapse: "collapse",
                          fontSize: 12,
                        }}
                      >
                        <thead>
                          <tr
                            style={{
                              background: tokens.colorNeutralBackground3,
                            }}
                          >
                            {getPreviewRows().headers.map((h, i) => (
                              <th
                                key={i}
                                style={{
                                  padding: "8px 12px",
                                  textAlign: "left",
                                  fontWeight: 600,
                                  borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                                }}
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {getPreviewRows().rows.map((row, i) => (
                            <tr key={i}>
                              {row.map((cell, j) => (
                                <td
                                  key={j}
                                  style={{
                                    padding: "6px 12px",
                                    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                                  }}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Import Result */}
                {importResult && (
                  <div
                    style={{
                      marginTop: 16,
                      padding: 16,
                      background: importResult.errors?.length
                        ? tokens.colorPaletteYellowBackground1
                        : tokens.colorPaletteGreenBackground1,
                      borderRadius: 4,
                    }}
                  >
                    <Body1>
                      Imported {importResult.inserted} of {importResult.total}{" "}
                      rows successfully.
                    </Body1>
                    {importResult.errors && importResult.errors.length > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <Caption1
                          style={{ color: tokens.colorPaletteRedForeground1 }}
                        >
                          Errors:
                        </Caption1>
                        {importResult.errors.map((err, i) => (
                          <Caption1
                            key={i}
                            style={{
                              display: "block",
                              color: tokens.colorPaletteRedForeground1,
                            }}
                          >
                            {err}
                          </Caption1>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </DialogContent>
              <DialogActions>
                <Button
                  appearance="secondary"
                  onClick={() => setImportModalOpen(false)}
                >
                  {importResult ? "Close" : "Cancel"}
                </Button>
                {!importResult && (
                  <Button
                    appearance="primary"
                    onClick={handleImport}
                    disabled={importing || !importContent.trim()}
                    icon={importing ? <Spinner size="tiny" /> : undefined}
                  >
                    {importing ? "Importing..." : "Import"}
                  </Button>
                )}
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      </div>
    </div>
  );
}
