export type TaskState = "done" | "now" | "next";

export const firstEmpty = (values: string[]) => values.findIndex(value => !value.trim());

export const taskState = (open: boolean, filled: boolean): TaskState => open ? "now" : filled ? "done" : "next";
