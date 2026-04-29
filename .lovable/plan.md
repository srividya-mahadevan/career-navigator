## Root cause

Tailor.tsx renders blank because of a **Rules of Hooks violation**.

- All `useState` declarations live at the top of the component (lines 88–109).
- Early returns occur at lines 359 (`if (loading) return …`) and 367 (`if (!job) return …`).
- A new `useState` for `manualCopy` was added at **line 398**, which is **after** those conditional early returns.

On the first render `loading` is `true`, the component returns the loading UI, and only the hooks above line 359 run. On a later render, when `loading` flips to `false`, React reaches line 398 and sees an extra hook that wasn't there before, throwing "Rendered more hooks than during the previous render" and unmounting the entire page → blank screen.

## Fix

Single-line move; no behavior change.

1. **Move the `manualCopy` state up** with the other `useState` calls (around line 106), so every hook runs unconditionally on every render.
   ```ts
   const [manualCopy, setManualCopy] = useState<{ open: boolean; text: string }>({ open: false, text: "" });
   ```
2. **Delete** the misplaced declaration at line 398.

That alone restores the page. The user's other listed concerns — fuzzy match safety, optional chaining, effect deps — are already handled in the current code (`applySuggestionToResume` guards on empty `from`/`to`; the existing `useEffect`s have correct deps; `resume` is null-checked before every render path that uses it). I will not introduce error boundaries or speculative `?.` rewrites since they would mask real bugs and are unnecessary for this crash.

## Verification

- Reload `/tailor` route — page should render the loading state, then the workspace once data resolves.
- Trigger an Apply Edit that intentionally fails to confirm the manual-copy dialog still opens.
