/* eslint-disable @typescript-eslint/no-require-imports -- Node preload must run before ESM loading. */
const childProcess = require("node:child_process");
const { syncBuiltinESMExports } = require("node:module");

const originalExec = childProcess.exec;

if (
  process.argv.some((value) => value.includes("vitest")) &&
  !process.argv.some((value) => value.startsWith("--pool"))
) {
  process.argv.push("--pool=threads");
}

if (process.argv.includes("build")) {
  const { defaultConfig } = require("next/dist/server/config-shared");
  defaultConfig.experimental.workerThreads = true;
}

// The managed Windows sandbox blocks `net use`, which Vite calls only to
// optimize realpath handling. Report that optional probe as unavailable.
childProcess.exec = function sandboxSafeExec(command, ...args) {
  if (command === "net use") {
    const callback = args.find((value) => typeof value === "function");
    queueMicrotask(() => callback?.(new Error("net use unavailable"), "", ""));
    return undefined;
  }
  return originalExec.call(this, command, ...args);
};

syncBuiltinESMExports();
