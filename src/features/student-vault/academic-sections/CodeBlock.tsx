import { useState, type ReactNode } from "react";
import * as Prism from "prismjs";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-c";
import "prismjs/components/prism-cpp";
import "prismjs/components/prism-css";
import "prismjs/components/prism-java";
import "prismjs/components/prism-json";
import "prismjs/components/prism-python";
import "prismjs/components/prism-sql";

import { Button } from "@/components/ui/button";
import type { CodeLanguage } from "../services/academicSectionService";

const TOKEN_COLORS: Record<string, string> = {
  keyword: "text-[#F47721]",
  builtin: "text-[#F47721]",
  tag: "text-[#F47721]",
  selector: "text-[#F47721]",
  important: "text-[#F47721]",
  string: "text-emerald-300",
  "attr-value": "text-emerald-300",
  number: "text-amber-300",
  boolean: "text-amber-300",
  comment: "text-muted-foreground",
  function: "text-sky-300",
  "class-name": "text-sky-300",
  constant: "text-sky-300",
  operator: "text-violet-300",
  punctuation: "text-[#F2F2F2]",
  property: "text-sky-200",
  "attr-name": "text-sky-200",
};

function renderToken(token: string | Prism.Token, key: string): ReactNode {
  if (typeof token === "string") return token;
  const alias = Array.isArray(token.alias) ? token.alias.join(" ") : (token.alias ?? "");
  const color = TOKEN_COLORS[token.type] ?? TOKEN_COLORS[alias];
  return (
    <span key={key} className={`token ${token.type} ${alias} ${color ?? ""}`}>
      {renderTokenStream(token.content, key)}
    </span>
  );
}

function renderTokenStream(stream: Prism.TokenStream, prefix: string): ReactNode {
  if (!Array.isArray(stream)) return renderToken(stream, prefix);
  return stream.map((token, index) => renderToken(token, `${prefix}-${index}`));
}

function highlightedCode(code: string, language: CodeLanguage) {
  if (language === "plain-text") return [code];
  const grammar = Prism.languages[language === "html" ? "markup" : language];
  return grammar ? Prism.tokenize(code, grammar) : [code];
}

export function CodeBlock({ code, language }: { code: string; language: CodeLanguage }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  async function copyCode() {
    setCopied(false);
    setCopyError("");
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopyError("Could not copy code. Check clipboard permissions and try again.");
    }
  }

  return (
    <div className="overflow-hidden rounded-sm border border-border bg-background">
      <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2">
        <span className="text-xs text-muted-foreground">
          {language === "plain-text"
            ? "Plain Text"
            : language === "cpp"
              ? "C++"
              : language === "html"
                ? "HTML"
                : language[0]!.toUpperCase() + language.slice(1)}
        </span>
        <Button type="button" size="sm" variant="outline" onClick={() => void copyCode()}>
          {copied ? "Copied" : "Copy Code"}
        </Button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-5">
        <code className="font-mono text-[#F2F2F2]">
          {renderTokenStream(highlightedCode(code, language), "code")}
        </code>
      </pre>
      {copyError && (
        <p role="alert" className="border-t border-border px-3 py-2 text-xs text-destructive">
          {copyError}
        </p>
      )}
    </div>
  );
}
