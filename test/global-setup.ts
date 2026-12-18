import { mkdirSync, rmSync } from "node:fs";

const clean = () => {
  for (const s of ["", "-wal", "-shm"]) rmSync(`./data/test.db${s}`, { force: true });
};

// The db client opens the file on import, so the test database is reset before any test module loads.
export function setup() {
  mkdirSync("./data", { recursive: true });
  clean();
}
export function teardown() {
  clean();
}
