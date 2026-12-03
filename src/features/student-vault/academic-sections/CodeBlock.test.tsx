import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CodeBlock } from "./CodeBlock";

describe("CodeBlock", () => {
  it("highlights code and copies the exact source", async () => {
    const code = "const answer = 42;\n";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<CodeBlock code={code} language="javascript" />);

    expect(document.querySelector(".token.keyword")).toHaveTextContent("const");
    fireEvent.click(screen.getByRole("button", { name: "Copy Code" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(code));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
  });
});
