import { useEffect, useState, type ReactNode } from "react";
import { Check, Clipboard } from "lucide-react";

type Props = {
  value: string;
  label?: string;
  children?: ReactNode;
};

export function CopyButton({
  value,
  label = value,
  children,
  className = "clipboard",
}: Props & { className?: string }) {
  const [copied, setCopied] = useState<{ value: string }>();
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied({ value });
    } catch {
      setCopied(undefined);
      window.prompt("Copy value", value);
    }
  }

  const done = copied?.value === value;
  const title = done ? "Copied" : "Copy " + label;
  return (
    <button type="button" className={className} title={title} aria-label={title} onClick={copy}>
      {children}
      {done ? <Check size={16} /> : <Clipboard size={16} />}
    </button>
  );
}

export function CopyValue({ value, label, children }: Props) {
  return (
    <span className="copy-value">
      <code className={/^0x[0-9a-f]+$/i.test(value) ? "hex-value" : undefined}>
        {children ?? value}
      </code>
      <CopyButton value={value} label={label} />
    </span>
  );
}

export function MessageText({ text }: { text: string }) {
  // Captured addresses and transaction IDs occupy the odd slots.
  return text
    .split(/\b(0x[\da-f]{40}|0x[\da-f]{64})\b/i)
    .map((part, index) => (index % 2 ? <CopyValue key={index} value={part} /> : part));
}
