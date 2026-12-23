// Shared enums with no database imports, so client components can use them.
export const registrationModes = ["anonymous", "name", "name_email", "verified"] as const;
export const answerTypes = ["yes_no", "value_choice", "value_text", "value_multi"] as const;
/** Answer types where participants pick from the facilitator's list of choices. */
export const choiceTypes = ["value_choice", "value_multi"] as const;
export function isChoiceType(t: string): t is (typeof choiceTypes)[number] {
  return (choiceTypes as readonly string[]).includes(t);
}
export const tenantRoles = ["admin", "facilitator"] as const;
export type TenantRole = (typeof tenantRoles)[number];
