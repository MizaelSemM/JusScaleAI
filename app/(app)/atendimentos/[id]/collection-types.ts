import type { CollectionLinkSummary } from "@/server/services/collection-links";

export type CollectionFormState = {
  error?: string;
  /** Token completo devolvido uma única vez na criação; nunca persistido. */
  token?: string;
  formName?: string;
  expiresAt?: Date;
};

export type PublishedFormOption = {
  id: string;
  name: string;
};

export type CollectionSectionProps = {
  matterId: string;
  organizationId: string;
  forms: PublishedFormOption[];
  links: CollectionLinkSummary[];
  canCreate: boolean;
};
