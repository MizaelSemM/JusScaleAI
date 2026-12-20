import type { FormDefinition } from "@/lib/forms/field-types";

export type FormHeaderValues = {
  name: string;
  description: string;
  area: string;
};

export type FormEditorValues = FormHeaderValues & {
  definition: FormDefinition;
};

export type FormEditorField = keyof FormHeaderValues | "definition";

export type FormFormState = {
  error?: string;
  fieldErrors?: Partial<Record<FormEditorField, string[]>>;
};

export type FormManagementState = {
  error?: string;
};
