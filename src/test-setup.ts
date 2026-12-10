/*
  Before every test file: the lender's server module (server/index.mjs) keeps its stores in a data
  folder, and tests that import it must never write to the real one in this checkout (data/),
  where a dev server may be running. Each test worker gets its own folder under the system's
  temporary directory. A test file that sets DATA_DIR itself keeps its own.
*/
import os from "node:os"
import path from "node:path"

process.env.DATA_DIR ??= path.join(os.tmpdir(), `samjha-test-${process.pid}-${Date.now()}`)
