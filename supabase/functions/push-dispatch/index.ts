import { createPushDispatchHandler } from "./handler.ts";

// Deploy with verify_jwt=false only with ADSE_PUSH_WEBHOOK_SECRET configured.
// All requests are authenticated by the mandatory server-only header in handler.
Deno.serve(createPushDispatchHandler({ getEnv: name => Deno.env.get(name) }));
