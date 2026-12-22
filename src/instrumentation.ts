import { PHASE_PRODUCTION_BUILD } from "next/constants";

/**
 * Startup hook for the self-hosted Node process: applies pending migrations and starts a one-minute
 * ticker that expires lapsed invites and sends scheduled SMS (see instrumentation-node.ts).
 * Node-only code lives in a separate module so the Edge bundle never sees node: imports.
 * If the app ever runs as several instances, move the ticker to a single cron job.
 */
export async function register() {
  // `next build` loads instrumentation in every worker; the build must not touch the database
  // or demand runtime secrets (a Docker build has neither).
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD) await import("./instrumentation-node");
}
