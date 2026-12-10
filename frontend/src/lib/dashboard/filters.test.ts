import { describe, expect, it } from "vitest";
import { formatVnd } from "@/lib/format";
import { bucketLabel, dashboardPeriodError } from "./filters";

describe("bộ lọc dashboard", () => {
  it("chấp nhận đúng 366 ngày và từ chối khoảng dài hơn, ngược hoặc sai lịch", () => {
    expect(dashboardPeriodError("2024-01-01", "2024-12-31")).toBeNull();
    expect(dashboardPeriodError("2024-01-01", "2025-01-01")).toContain("366");
    expect(dashboardPeriodError("2026-04-09", "2026-04-08")).toContain("Ngày kết thúc");
    expect(dashboardPeriodError("2026-02-29", "2026-03-04")).toContain("hợp lệ");
  });

  it("hiển thị mốc ngày/tháng và tổng VND lớn mà không làm tròn", () => {
    expect(bucketLabel("2026-11-01", false)).toBe("01/11/2026");
    expect(bucketLabel("2026-11-01", true)).toBe("11/2026");
    expect(formatVnd(BigInt("9007199254770999"))).toContain("9.007.199.254.770.999");
  });
});
