import { spawnSync } from "node:child_process";
import { mkdtempSync, unlinkSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

function check(contents: string | Buffer) {
  const dir = mkdtempSync(join(tmpdir(), "ielts-copy-"));
  const file = join(dir, "copy.json");
  writeFileSync(file, contents);
  try {
    return spawnSync(process.execPath, ["scripts/restore.mjs", "--check", file], {
      encoding: "utf8", env: { ...process.env, DATABASE_URL: "" },
    });
  } finally {
    unlinkSync(file);
    rmdirSync(dir);
  }
}

it("checks an older copy offline and prints counts only", () => {
  const result = check(JSON.stringify({ format: 1, students: [{
    id: "fe7282de-a521-452b-b827-a72e74314c62", name: "PRIVATE_NAME",
    createdAt: "2026-12-01T10:00:00.123456Z", removedAt: null, works: [],
  }] }));
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("Students: 1, works: 0, submissions: 0");
  expect(result.stdout).not.toContain("PRIVATE_NAME");
});

it.each([
  '{"students":[PRIVATE_NAME',
  '{"format":1,"students":[{"name":"PRIVATE_NAME"}]}',
  Buffer.concat([Buffer.from('{"format":1,"students":[],"extra":"'), Buffer.from([255]), Buffer.from('"}')]),
])("fails closed without printing input on invalid file %#", input => {
  const result = check(input);
  expect(result.status).toBe(1);
  expect(result.stdout).toBe("");
  expect(result.stderr).toMatch(/Cannot read the backup|not a copy/);
  expect(result.stderr).not.toContain("PRIVATE_NAME");
});
