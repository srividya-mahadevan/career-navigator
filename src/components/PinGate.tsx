import { useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "pmm.unlocked";
const DEFAULT_PIN = "1234";

export function isUnlocked() {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function lockApp() {
  try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  window.location.reload();
}

export default function PinGate({ children }: { children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState<boolean>(() => isUnlocked());
  const [digits, setDigits] = useState<string[]>(["", "", "", ""]);
  const [error, setError] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!unlocked) inputs.current[0]?.focus();
  }, [unlocked]);

  if (unlocked) return <>{children}</>;

  const submit = (pin: string) => {
    if (pin === DEFAULT_PIN) {
      try { window.localStorage.setItem(STORAGE_KEY, "1"); } catch { /* ignore */ }
      setUnlocked(true);
    } else {
      setError(true);
      setDigits(["", "", "", ""]);
      setTimeout(() => {
        setError(false);
        inputs.current[0]?.focus();
      }, 400);
    }
  };

  const handleChange = (i: number, val: string) => {
    const v = val.replace(/\D/g, "").slice(0, 1);
    const next = [...digits];
    next[i] = v;
    setDigits(next);
    if (v && i < 3) inputs.current[i + 1]?.focus();
    if (next.every((d) => d !== "")) submit(next.join(""));
  };

  const handleKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) inputs.current[i - 1]?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4);
    if (text.length === 4) {
      e.preventDefault();
      setDigits(text.split(""));
      submit(text);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 p-6">
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-xl border border-slate-200 p-8">
        <div className="flex flex-col items-center text-center">
          <div className="h-12 w-12 rounded-full bg-slate-900 text-white flex items-center justify-center mb-4">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">PMM Career Agent</h1>
          <p className="text-sm text-slate-500 mt-1">Enter your 4-digit PIN to continue</p>
        </div>
        <div className="mt-6 flex items-center justify-center gap-3" onPaste={handlePaste}>
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => (inputs.current[i] = el)}
              value={d}
              inputMode="numeric"
              autoComplete="one-time-code"
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKey(i, e)}
              className={cn(
                "h-14 w-12 rounded-lg border text-center text-2xl font-semibold outline-none transition-all",
                error
                  ? "border-red-400 bg-red-50 text-red-700 animate-pulse"
                  : "border-slate-300 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10",
              )}
            />
          ))}
        </div>
        {error && <p className="mt-4 text-xs text-center text-red-600">Incorrect PIN. Try again.</p>}
      </div>
    </div>
  );
}
