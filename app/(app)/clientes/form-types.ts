import type { PersonType } from "@/lib/generated/prisma/enums";

export type ClientFormValues = {
  personType: PersonType;
  name: string;
  email: string;
  phone: string;
  document: string;
  notes: string;
};

export type ClientFormField = keyof ClientFormValues;

export type ClientFormState = {
  error?: string;
  fieldErrors?: Partial<Record<ClientFormField, string[]>>;
};
