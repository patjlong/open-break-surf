export const BILLING_DISABLED_ERROR = "Billing is not enabled yet";

export function isBillingEnabled(): boolean {
  return process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";
}
