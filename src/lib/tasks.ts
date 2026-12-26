export type Task = 1 | 2;

/** Task 1 ids start with "task1-". Nothing else looks at the prefix. */
export const taskOf = (id: string): Task => id.startsWith("task1-") ? 1 : 2;

export type TaskState = "done" | "now" | "next";

export const firstEmpty = (values: string[]) => values.findIndex(value => !value.trim());

export const taskState = (open: boolean, filled: boolean): TaskState => open ? "now" : filled ? "done" : "next";
