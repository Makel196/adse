import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { createBuildOptions, prepareDist } from "./build.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

prepareDist();
const ctx = await esbuild.context(createBuildOptions(false));
await ctx.watch();
const server = await ctx.serve({
  servedir: path.join(rootDir, "dist"),
  port: 5173,
});

console.log(`ADSE dev sunucusu hazir: http://localhost:${server.port}`);
