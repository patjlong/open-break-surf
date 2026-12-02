import "server-only";

import Stripe from "stripe";

/** Construct Stripe only after the caller has checked runtime configuration. */
export function createStripeClient(secretKey: string): Stripe {
  return new Stripe(secretKey);
}
