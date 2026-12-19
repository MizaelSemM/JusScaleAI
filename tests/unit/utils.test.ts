import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("combina classes condicionais", () => {
    expect(cn("text-sm", { hidden: false, "font-semibold": true })).toBe(
      "text-sm font-semibold",
    );
  });

  it("resolve conflitos de classes do Tailwind", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });
});
