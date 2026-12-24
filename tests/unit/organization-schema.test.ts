import { describe, expect, it } from "vitest";
import { selectOrganizationSchema } from "@/lib/schemas/organization";

describe("lib/schemas/organization", () => {
  it("aceita e normaliza o id da organização", () => {
    expect(
      selectOrganizationSchema.parse({ organizationId: "  org-1  " }),
    ).toEqual({ organizationId: "org-1" });
  });

  it("rejeita seleção ausente, vazia ou não textual", () => {
    expect(selectOrganizationSchema.safeParse({}).success).toBe(false);
    expect(
      selectOrganizationSchema.safeParse({ organizationId: "   " }).success,
    ).toBe(false);
    expect(
      selectOrganizationSchema.safeParse({ organizationId: 123 }).success,
    ).toBe(false);
  });
});
