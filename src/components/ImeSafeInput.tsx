import React, { useCallback, useEffect, useImperativeHandle, useRef } from "react";
import type { TabSlot } from "../protocol";
import { useWorkspaceStore } from "../store/useWorkspaceStore";

export type TextDirection = "ltr" | "rtl" | "auto";

export interface ImeSafeInputProps {
  externalValue: string;
  onCommit: (nextValue: string) => void;
  dir?: TextDirection;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  type?: string;
  autoComplete?: string;
  enterKeyHint?: "enter" | "done" | "go" | "next" | "previous" | "search" | "send";
  spellCheck?: boolean;
  dataYwRef?: string;
}

export const ImeSafeInput = React.memo(
  React.forwardRef<HTMLInputElement, ImeSafeInputProps>(function ImeSafeInput(
    {
      externalValue,
      onCommit,
      dir = "auto",
      placeholder,
      ariaLabel,
      className,
      type = "text",
      autoComplete = "off",
      enterKeyHint,
      spellCheck,
      dataYwRef,
    },
    forwardedRef
  ) {
    const innerRef = useRef<HTMLInputElement | null>(null);
    const isFocusedRef = useRef(false);
    const isComposingRef = useRef(false);
    const onCommitRef = useRef(onCommit);
    onCommitRef.current = onCommit;

    useImperativeHandle(forwardedRef, () => innerRef.current as HTMLInputElement, []);

    useEffect(() => {
      const el = innerRef.current;
      if (!el) return;
      if (!isFocusedRef.current && !isComposingRef.current && el.value !== externalValue) {
        el.value = externalValue;
      }
    }, [externalValue]);

    return (
      <input
        ref={innerRef}
        type={type}
        dir={dir}
        data-yw-ref={dataYwRef}
        defaultValue={externalValue}
        autoComplete={autoComplete}
        autoCorrect={type === "url" ? "off" : undefined}
        autoCapitalize={type === "url" || type === "search" ? "none" : undefined}
        spellCheck={spellCheck ?? (type === "url" ? false : undefined)}
        enterKeyHint={enterKeyHint ?? (type === "search" ? "search" : type === "url" ? "go" : undefined)}
        onFocus={() => {
          isFocusedRef.current = true;
        }}
        onBlur={(e) => {
          isFocusedRef.current = false;
          isComposingRef.current = false;
          onCommitRef.current(e.currentTarget.value);
        }}
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={(e) => {
          isComposingRef.current = false;
          onCommitRef.current(e.currentTarget.value);
        }}
        onChange={(e) => {
          if (!isComposingRef.current) {
            onCommitRef.current(e.currentTarget.value);
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={className}
      />
    );
  })
);

export interface ImeSafeTextareaProps {
  externalValue: string;
  onCommit: (nextValue: string) => void;
  dir?: TextDirection;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  rows?: number;
  dataYwRef?: string;
}

export const ImeSafeTextarea = React.memo(
  React.forwardRef<HTMLTextAreaElement, ImeSafeTextareaProps>(function ImeSafeTextarea(
    {
      externalValue,
      onCommit,
      dir = "auto",
      placeholder,
      ariaLabel,
      className,
      rows = 2,
      dataYwRef,
    },
    forwardedRef
  ) {
    const innerRef = useRef<HTMLTextAreaElement | null>(null);
    const isFocusedRef = useRef(false);
    const isComposingRef = useRef(false);
    const onCommitRef = useRef(onCommit);
    onCommitRef.current = onCommit;

    useImperativeHandle(forwardedRef, () => innerRef.current as HTMLTextAreaElement, []);

    useEffect(() => {
      const el = innerRef.current;
      if (!el) return;
      if (!isFocusedRef.current && !isComposingRef.current && el.value !== externalValue) {
        el.value = externalValue;
      }
    }, [externalValue]);

    return (
      <textarea
        ref={innerRef}
        rows={rows}
        dir={dir}
        data-yw-ref={dataYwRef}
        defaultValue={externalValue}
        onFocus={() => {
          isFocusedRef.current = true;
        }}
        onBlur={(e) => {
          isFocusedRef.current = false;
          isComposingRef.current = false;
          onCommitRef.current(e.currentTarget.value);
        }}
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={(e) => {
          isComposingRef.current = false;
          onCommitRef.current(e.currentTarget.value);
        }}
        onChange={(e) => {
          if (!isComposingRef.current) {
            onCommitRef.current(e.currentTarget.value);
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={className}
      />
    );
  })
);

export interface StoreBoundFieldProps {
  slot: TabSlot;
  elementRef: string;
  fallbackValue?: string;
  dir?: TextDirection;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  type?: string;
  rows?: number;
}

export const StoreBoundTabInput: React.FC<StoreBoundFieldProps> = React.memo(
  ({ slot, elementRef, fallbackValue = "", dir = "auto", placeholder, ariaLabel, className, type = "text" }) => {
    const storeKey = `${slot}:${elementRef}`;
    const storedValue = useWorkspaceStore((s) => s.mockInputs[storeKey]);
    const effectiveExternal = storedValue ?? fallbackValue;

    const handleCommit = useCallback(
      (nextVal: string) => {
        useWorkspaceStore.getState().setMockInputValue(slot, elementRef, nextVal);
      },
      [slot, elementRef]
    );

    return (
      <ImeSafeInput
        externalValue={effectiveExternal}
        onCommit={handleCommit}
        dir={dir}
        type={type}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        className={className}
        dataYwRef={elementRef}
      />
    );
  }
);

export const StoreBoundTabTextarea: React.FC<StoreBoundFieldProps> = React.memo(
  ({ slot, elementRef, fallbackValue = "", dir = "auto", placeholder, ariaLabel, className, rows = 2 }) => {
    const storeKey = `${slot}:${elementRef}`;
    const storedValue = useWorkspaceStore((s) => s.mockInputs[storeKey]);
    const effectiveExternal = storedValue ?? fallbackValue;

    const handleCommit = useCallback(
      (nextVal: string) => {
        useWorkspaceStore.getState().setMockInputValue(slot, elementRef, nextVal);
      },
      [slot, elementRef]
    );

    return (
      <ImeSafeTextarea
        externalValue={effectiveExternal}
        onCommit={handleCommit}
        dir={dir}
        rows={rows}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        className={className}
        dataYwRef={elementRef}
      />
    );
  }
);
