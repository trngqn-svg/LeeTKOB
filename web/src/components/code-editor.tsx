import MonacoEditor, { loader, type OnMount } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import "monaco-editor/features/bracketMatching/register";
import "monaco-editor/features/clipboard/register";
import "monaco-editor/features/comment/register";
import "monaco-editor/features/cursorUndo/register";
import "monaco-editor/features/find/register";
import "monaco-editor/features/indentation/register";
import "monaco-editor/features/linesOperations/register";
import "monaco-editor/features/wordOperations/register";
import "monaco-editor/languages/definitions/cpp/register";
import { useEffect, useRef, useState } from "react";

// Monaco comes from our own build, not from a CDN: the page's Content-Security-Policy
// allows scripts from this origin only (deploy/Caddyfile).
self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });
monaco.editor.defineTheme("leetkob", {
  base: "vs-dark",
  inherit: true,
  rules: [],
  colors: { "editor.background": "#262626" },
});

type CodeEditor = Parameters<OnMount>[0];

export default function CodeEditor({
  value,
  onChange,
  highlight = [],
  reveal = null,
  onLineClick,
  label,
}: {
  value: string;
  /** Without it the code is read-only. */
  onChange?: (value: string) => void;
  /** Evidence lines, 1-based. */
  highlight?: number[];
  /** Scrolls to this line; a new object scrolls again, even to the same line. */
  reveal?: { line: number } | null;
  /** A click on a line number. */
  onLineClick?: (line: number) => void;
  label: string;
}) {
  const [editor, setEditor] = useState<CodeEditor | null>(null);
  const lineClick = useRef(onLineClick);
  useEffect(() => {
    lineClick.current = onLineClick;
  });

  const lines = highlight.join(",");
  useEffect(() => {
    if (!editor || lines === "") return;
    const decorations = editor.createDecorationsCollection(
      lines.split(",").map((line) => ({
        range: new monaco.Range(Number(line), 1, Number(line), 1),
        options: {
          isWholeLine: true,
          className: "evidence-line",
          marginClassName: "evidence-line evidence-margin",
        },
      })),
    );
    return () => decorations.clear();
  }, [editor, lines, value]);

  useEffect(() => {
    if (editor && reveal) editor.revealLineInCenter(reveal.line);
  }, [editor, reveal, value]);

  useEffect(() => {
    if (!editor) return;
    const listener = editor.onMouseDown((event) => {
      if (
        event.target.type ===
          monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS &&
        event.target.position
      ) {
        lineClick.current?.(event.target.position.lineNumber);
      }
    });
    return () => listener.dispose();
  }, [editor]);

  return (
    <MonacoEditor
      language="cpp"
      theme="leetkob"
      value={value}
      onChange={(next) => onChange?.(next ?? "")}
      onMount={setEditor}
      loading={<p className="text-muted">Đang tải editor…</p>}
      options={{
        ariaLabel: label,
        automaticLayout: true,
        fontFamily: "JetBrains Mono Variable, monospace",
        fontSize: 13,
        lineNumbersMinChars: 3,
        minimap: { enabled: false },
        padding: { top: 12 },
        readOnly: onChange === undefined,
        renderLineHighlight: onChange ? "line" : "none",
        scrollBeyondLastLine: false,
        tabSize: 4,
      }}
    />
  );
}
