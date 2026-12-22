import { expect, it } from "vitest";
import { ringPath } from "./Pencil";

it("동그라미는 날짜마다 다르고, 같은 날짜면 늘 같다", () => {
  expect(ringPath("2026-12-22")).toBe(ringPath("2026-12-22"));
  expect(ringPath("2026-12-22")).not.toBe(ringPath("2026-12-23"));
});
it("동그라미는 칸을 벗어나지 않는다", () => {
  for (let i = 0; i < 366; i++)
    for (const n of ringPath(`day${i}`).match(/[\d.]+/g)!.map(Number)) expect(Math.abs(n - 20)).toBeLessThan(21);
});
