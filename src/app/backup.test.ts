import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "./teacher/backup/route";

const mocks = vi.hoisted(() => ({
  teacher: vi.fn(), db: vi.fn(), stream: vi.fn(() => "{}"),
}));
vi.mock("@/server/auth/request", () => ({ isTeacher: mocks.teacher }));
vi.mock("@/server/db", () => ({ getDb: mocks.db }));
vi.mock("@/server/backup", () => ({ backupStream: mocks.stream }));

beforeEach(() => { vi.clearAllMocks(); });

it("does not read or cache work without a teacher session", async () => {
  mocks.teacher.mockResolvedValue(false);
  const response = await GET();
  expect(response.status).toBe(401);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).toBe("");
  expect(mocks.db).not.toHaveBeenCalled();
  expect(mocks.stream).not.toHaveBeenCalled();
});

it("serves the teacher a private download without names in the filename", async () => {
  mocks.teacher.mockResolvedValue(true);
  const response = await GET();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="ielts-works-\d{4}-\d{2}-\d{2}\.json"$/);
  expect(response.headers.get("x-robots-tag")).toBe("noindex");
  expect(await response.text()).toBe("{}");
});
