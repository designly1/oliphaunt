"use client";

import { useState, useCallback } from "react";
import {
  Dialog,
  DialogSurface,
  DialogTitle,
  DialogBody,
  DialogActions,
  DialogContent,
  Button,
  Input,
  Label,
  Body1,
  tokens,
} from "@fluentui/react-components";

interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  confirmButtonAppearance?: "primary" | "secondary" | "subtle";
  requireInput?: string; // If provided, user must type this exact string to confirm
}

export function useDialog() {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<ConfirmDialogOptions | null>(null);
  const [resolvePromise, setResolvePromise] = useState<
    ((value: boolean) => void) | null
  >(null);
  const [inputValue, setInputValue] = useState("");
  const [inputError, setInputError] = useState("");

  const confirm = useCallback(
    (opts: ConfirmDialogOptions): Promise<boolean> => {
      return new Promise((resolve) => {
        setOptions(opts);
        setInputValue("");
        setInputError("");
        setIsOpen(true);
        setResolvePromise(() => resolve);
      });
    },
    []
  );

  const handleConfirm = useCallback(() => {
    if (options?.requireInput) {
      if (inputValue !== options.requireInput) {
        setInputError(`Please type "${options.requireInput}" to confirm`);
        return;
      }
    }
    setIsOpen(false);
    if (resolvePromise) {
      resolvePromise(true);
    }
    setOptions(null);
    setResolvePromise(null);
  }, [options, inputValue, resolvePromise]);

  const handleCancel = useCallback(() => {
    setIsOpen(false);
    if (resolvePromise) {
      resolvePromise(false);
    }
    setOptions(null);
    setResolvePromise(null);
    setInputValue("");
    setInputError("");
  }, [resolvePromise]);

  const handleInputChange = useCallback(
    (_: unknown, data: { value: string }) => {
      setInputValue(data.value);
      if (inputError && data.value === options?.requireInput) {
        setInputError("");
      }
    },
    [inputError, options]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleConfirm();
      }
    },
    [handleConfirm]
  );

  const dialog = options ? (
    <Dialog
      open={isOpen}
      onOpenChange={(_, data) => !data.open && handleCancel()}
    >
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{options.title}</DialogTitle>
          <DialogContent
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 16,
              paddingTop: 16,
            }}
          >
            <Body1>{options.message}</Body1>
            {options.requireInput && (
              <div>
                <Label htmlFor="confirm-input">
                  Type <strong>&quot;{options.requireInput}&quot;</strong> to
                  confirm:
                </Label>
                <Input
                  id="confirm-input"
                  value={inputValue}
                  onChange={handleInputChange}
                  onKeyDown={handleKeyDown}
                  style={{ width: "100%", marginTop: 8 }}
                  autoFocus
                />
                {inputError && (
                  <Body1
                    style={{
                      color: tokens.colorPaletteRedForeground1,
                      marginTop: 8,
                    }}
                  >
                    {inputError}
                  </Body1>
                )}
              </div>
            )}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={handleCancel}>
              {options.cancelText || "Cancel"}
            </Button>
            <Button
              appearance={options.confirmButtonAppearance || "primary"}
              onClick={handleConfirm}
              disabled={
                options.requireInput
                  ? inputValue !== options.requireInput
                  : false
              }
            >
              {options.confirmText || "Confirm"}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  ) : null;

  return { confirm, dialog };
}
