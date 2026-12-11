// Attaching a subscriber to its durable JetStream consumer.
//
// The subscribers used to call consumers.add() on every start and treat "already in use" as
// fine. NATS 2.10+ answers "consumer already exists" when the stored consumer's config differs
// from the request (for example a server-side inactive_threshold), which those checks did not
// recognise, so the subscriber threw, retried every 10 seconds and never consumed: payments
// stopped reaching enrollments (Dec 2026). An existing consumer is now reused as it is, and it is
// only created when it is missing.

export interface DurableConfig {
  durable_name: string;
  filter_subject: string;
  [key: string]: unknown;
}

/** The two calls of the JetStream manager's consumers API this needs (also what tests fake). */
export interface ConsumerAdmin {
  info(stream: string, name: string): Promise<unknown>;
  add(stream: string, cfg: DurableConfig): Promise<unknown>;
}

function isNotFound(err: unknown): boolean {
  const code = (err as { api_error?: { err_code?: number } })?.api_error?.err_code;
  const msg = err instanceof Error ? err.message : String(err);
  return code === 10014 || /consumer not found/i.test(msg);
}

function isAlreadyThere(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /consumer already exists|consumer name already in use|existing consumer/i.test(msg);
}

export async function ensureDurableConsumer(admin: ConsumerAdmin, stream: string, cfg: DurableConfig): Promise<void> {
  try {
    await admin.info(stream, cfg.durable_name);
    return; // reuse it, whatever its config; it keeps its position in the stream
  } catch (err) {
    if (!isNotFound(err)) throw err;
  }
  try {
    await admin.add(stream, cfg);
  } catch (err) {
    // Another pod created it between the two calls.
    if (!isAlreadyThere(err)) throw err;
  }
}
