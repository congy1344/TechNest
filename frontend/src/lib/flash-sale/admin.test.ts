import { describe, expect, it } from "vitest";
import { adminCampaignFilters, adminCampaignHref, vietnamDateTimeToIso } from "./admin";

describe("quản trị flash sale", () => {
  it("chuyển giờ Việt Nam thành ISO 8601 có offset và giữ đúng ngày qua nửa đêm UTC", () => {
    const local = vietnamDateTimeToIso("2026-11-23T00:15");
    expect(local).toBe("2026-11-23T00:15:00+07:00");
    expect(new Date(local!).toISOString()).toBe("2026-11-22T17:15:00.000Z");
  });

  it("từ chối ngày bị tràn lịch và giá trị đã có múi giờ", () => {
    expect(vietnamDateTimeToIso("2026-02-29T09:30")).toBeNull();
    expect(vietnamDateTimeToIso("2028-02-29T09:30")).toBe("2028-02-29T09:30:00+07:00");
    expect(vietnamDateTimeToIso("2026-11-23T00:15Z")).toBeNull();
    expect(vietnamDateTimeToIso("")).toBeNull();
  });

  it("giữ bộ lọc và trang khi điều hướng, đồng thời chuẩn hóa tham số sai", () => {
    const filters = adminCampaignFilters(new URLSearchParams("status=ENDED&page=2"));
    expect(filters).toEqual({ status: "ENDED", page: 2 });
    expect(adminCampaignHref(filters.page, filters.status)).toBe("/admin/flash-sales?status=ENDED&page=2");
    expect(adminCampaignFilters(new URLSearchParams("status=UNKNOWN&page=-1"))).toEqual({ status: undefined, page: 0 });
  });
});
