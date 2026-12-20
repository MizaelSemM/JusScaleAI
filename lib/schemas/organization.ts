import { z } from "zod";

export const selectOrganizationSchema = z.object({
  organizationId: z.string().trim().min(1),
});
