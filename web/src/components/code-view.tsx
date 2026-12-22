import { lazy, Suspense, type ComponentProps } from "react";

// Monaco is large: load it only when a page shows code.
const Editor = lazy(() => import("./code-editor.tsx"));

export function CodeView(props: ComponentProps<typeof Editor>) {
  return (
    <Suspense fallback={<p className="p-4 text-muted">Đang tải editor…</p>}>
      <Editor {...props} />
    </Suspense>
  );
}
