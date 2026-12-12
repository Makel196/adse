import { createVoiceIceHandler } from "./handler.ts";

Deno.serve(createVoiceIceHandler({ getEnv: (name) => Deno.env.get(name) }));
