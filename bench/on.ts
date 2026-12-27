import { BenchError } from "./essays";
import { main } from "./run";

/** The bench on another folder of marked essays: node --import ./bench/register.mjs bench/on.ts graded/new <arguments>. */
const [folder, ...args] = process.argv.slice(2);
if (!folder || folder.startsWith("--")) throw new BenchError("Name the folder first.");
await main(args, folder, undefined);
