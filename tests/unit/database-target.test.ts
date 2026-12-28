import { describe, expect, it } from "vitest";
import {
  assertLocalDatabaseTarget,
  isLocalDatabaseHost,
  parseDatabaseTarget,
} from "@/lib/database-target";

describe("database-target", () => {
  it("extrai identidade sem credenciais e normaliza host/porta/banco", () => {
    expect(
      parseDatabaseTarget(
        "postgresql://user:secret@LOCALHOST:5433/JusScale_Test?schema=public",
      ),
    ).toEqual({
      host: "localhost",
      port: "5433",
      database: "JusScale_Test",
      identity: "localhost:5433/JusScale_Test",
    });
  });

  it("usa porta 5432 quando omitida e aceita IPv6 local", () => {
    expect(parseDatabaseTarget("postgres://u:p@[::1]/jusscale").identity).toBe(
      "::1:5432/jusscale",
    );
  });

  it("rejeita URL ausente, inválida ou de outro protocolo", () => {
    expect(() => parseDatabaseTarget("")).toThrow(/não configurada/);
    expect(() => parseDatabaseTarget("não-é-url")).toThrow(
      /deve ser uma URL PostgreSQL válida/,
    );
    expect(() =>
      parseDatabaseTarget("mysql://localhost:3306/jusscale"),
    ).toThrow(/deve ser uma URL PostgreSQL válida/);
    expect(() => parseDatabaseTarget("postgresql://localhost")).toThrow(
      /host e nome do banco/,
    );
  });

  it("identifica apenas hosts locais", () => {
    expect(isLocalDatabaseHost("localhost")).toBe(true);
    expect(isLocalDatabaseHost("127.0.0.1")).toBe(true);
    expect(isLocalDatabaseHost("::1")).toBe(true);
    expect(isLocalDatabaseHost("[::1]")).toBe(true);
    expect(isLocalDatabaseHost("db.projeto.supabase.co")).toBe(false);
  });

  it("aceita banco local e recusa banco remoto/piloto sem vazar credenciais", () => {
    expect(
      assertLocalDatabaseTarget(
        "postgresql://jusscale:jusscale@localhost:5432/jusscale",
      ).identity,
    ).toBe("localhost:5432/jusscale");

    expect(() =>
      assertLocalDatabaseTarget(
        "postgresql://postgres:segredo@db.piloto.supabase.co:5432/postgres",
      ),
    ).toThrow(/banco não local \(db\.piloto\.supabase\.co:5432\/postgres\)/);

    try {
      assertLocalDatabaseTarget(
        "postgresql://postgres:segredo@db.piloto.supabase.co:5432/postgres",
      );
    } catch (error) {
      expect(String(error)).not.toContain("segredo");
    }
  });
});
