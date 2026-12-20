export type MatterFormValues = {
  clientId: string;
  title: string;
  description: string;
  area: string;
};

export type MatterFormField = keyof MatterFormValues;

export type MatterFormState = {
  error?: string;
  fieldErrors?: Partial<Record<MatterFormField, string[]>>;
};

export type MatterStatusFormState = {
  error?: string;
};
