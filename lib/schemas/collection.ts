import { z } from "zod";
import {
  COLLECTION_LINK_DEFAULT_TTL_DAYS,
  COLLECTION_LINK_MAX_TTL_DAYS,
} from "@/lib/collection-token";
import { formIdSchema } from "@/lib/schemas/form";

const matterIdSchema = z
  .string({ error: "Atendimento inválido." })
  .trim()
  .min(1, "Atendimento inválido.")
  .max(100, "Atendimento inválido.");

const collectionLinkIdSchema = z
  .string({ error: "Link de coleta inválido." })
  .trim()
  .min(1, "Link de coleta inválido.")
  .max(100, "Link de coleta inválido.");

function toPositiveInteger(
  value: unknown,
  fallback: number,
  max?: number,
): number {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value.trim())
        ? Number(value.trim())
        : Number.NaN;

  if (
    !Number.isInteger(parsed) ||
    parsed < 1 ||
    (max !== undefined && parsed > max)
  ) {
    return fallback;
  }

  return parsed;
}

export const createCollectionLinkSchema = z.object({
  matterId: matterIdSchema,
  formVersionId: formIdSchema,
  expiresInDays: z.preprocess(
    (value) => toPositiveInteger(value, COLLECTION_LINK_DEFAULT_TTL_DAYS),
    z.number().int().min(1).max(COLLECTION_LINK_MAX_TTL_DAYS),
  ),
});

export const listCollectionLinksSchema = z.object({
  matterId: matterIdSchema,
});

export const revokeCollectionLinkSchema = z.object({
  linkId: collectionLinkIdSchema,
});

export type CreateCollectionLinkInput = z.infer<
  typeof createCollectionLinkSchema
>;
export type ListCollectionLinksInput = z.infer<
  typeof listCollectionLinksSchema
>;
export type RevokeCollectionLinkInput = z.infer<
  typeof revokeCollectionLinkSchema
>;
