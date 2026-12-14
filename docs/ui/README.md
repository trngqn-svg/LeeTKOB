# Frontend style guide and mock screens (PA#5)

Every page of `web/` follows this guide and the four mock screens below. The layout borrows the feel of a coding-practice site: a dark theme, the statement and the editor side by side, clear status colours. It borrows **only the layout**: no logo, name, icon or picture of LeetCode. The product is LeeTKOB.

The data and error names in the screens are examples. Real error names come from `docs/contract/`. The editable source of the screens is the team's design canvas (ask in the team chat for access); this folder holds the reference images.

## Libraries

- Vite, React and TypeScript in `web/`, served by Caddy at `/app/*`.
- Tailwind CSS, with the tokens below as CSS variables in `web/src/theme.css`.
- shadcn/ui for buttons, tabs, dialogs, tables and toasts (the code is copied into the repo).
- `@monaco-editor/react` for the C++ editor (`vs-dark`); decorations highlight evidence lines.
- `react-resizable-panels` for the split panes, `lucide-react` for icons.

## Colour tokens (dark by default)

| Token         | Value     | Used for                                            |
| ------------- | --------- | --------------------------------------------------- |
| `bg`          | `#1a1a1a` | Page background                                     |
| `panel`       | `#262626` | Cards, panes, tab bars                              |
| `panel-hover` | `#333333` | Table row on hover, selected item                   |
| `border`      | `#3e3e3e` | 1 px borders                                        |
| `text`        | `#eff1f6` | Main text                                           |
| `muted`       | `#9ca3af` | Labels, secondary text                              |
| `accent`      | `#f5a623` | The one primary button per screen (Submit, Publish) |
| `ok`          | `#2cbb5d` | Accepted, pass, appeal accepted                     |
| `bad`         | `#ef4743` | Wrong answer, violation, failed, appeal rejected    |
| `warn`        | `#ffc01e` | Queued, running, unsure, waiting                    |
| `info`        | `#3b82f6` | Published, notices                                  |

Type: Inter (or the system UI font) at 14 px for the interface, JetBrains Mono for code, test results and error codes. Corners 6 to 8 px, spacing in steps of 4 px, no heavy shadows.

## Rules every page follows

- The same 48 px top bar: LeeTKOB on the left, the links for the role, then the user's name, a role badge (Student or TA) and Log out.
- Colours come only from the tokens. A status is always a pill: the colour at 15% as background, the colour itself as text.
- Cards: `panel` background, 1 px `border`, 8 px corners. One `accent` button per screen.
- Work pages (lab, review) use resizable split panes. Reading pages (lists, results) are centred, 1080 to 1180 px wide.
- An API error shows as a `bad` toast with the problem+json `type` and `detail`, so the walkthrough shows the error the contract names.

## Mock screens

### 1. Student: lab list

A table of labs like a problem list: my status (a green tick once Accepted), title, deadline, lab state pill (Open in `warn`, Published in `info`), number of submissions, mark.

![Student: lab list](student-lab-list.png)

### 2. Student: lab page while judging

Statement on the left (tabs: Statement, Submissions, Result). Editor on the right with Upload .cpp and Submit. Under it, the judge result pane: the status pill moves from queued to running to the result without a reload, then one chip per test.

![Student: lab page while judging](student-lab-page.png)

### 3. Student: result after Publish, and appeals

The published mark, each deducted constraint with its evidence line (a click jumps to the code), and the appeal history: who decided, when and why. The form to send an appeal sits under it.

![Student: result after Publish and appeals](student-result-appeal.png)

### 4. TA: review queue

Counters for the lab, and Publish (disabled, with the reason, while reviews are pending). The item list with filters on the left, the code with the evidence line highlighted in the middle, the decision panel on the right (Pass or Violation, evidence lines, note).

![TA: review queue](ta-review-queue.png)
