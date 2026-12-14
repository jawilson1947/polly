// Shared enums with no database imports, so client components can use them.
export const registrationModes = ["anonymous", "name", "name_email", "verified"] as const;
export const answerTypes = ["yes_no", "value_choice", "value_text"] as const;
export const tenantRoles = ["admin", "facilitator"] as const;
export type TenantRole = (typeof tenantRoles)[number];
