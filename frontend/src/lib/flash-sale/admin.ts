import type { components } from "@/lib/api/schema";

type CampaignStatus = components["schemas"]["AdminFlashSale"]["status"];

export const campaignStatusLabels = {
  UPCOMING: "Sắp diễn ra",
  ACTIVE: "Đang diễn ra",
  ENDED: "Đã kết thúc",
} satisfies Record<CampaignStatus, string>;

export const campaignStatuses = Object.keys(campaignStatusLabels) as CampaignStatus[];

const vietnamTime = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

export function formatCampaignTime(value: string) {
  return vietnamTime.format(new Date(value));
}

export function vietnamDateTimeToIso(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const timestamp = `${value}:00+07:00`;
  const instant = Date.parse(timestamp);
  if (!Number.isFinite(instant)) return null;
  const localTime = new Date(instant + 7 * 60 * 60 * 1000).toISOString().slice(0, 16);
  return localTime === value ? timestamp : null;
}

export function adminCampaignFilters(params: { get(name: string): string | null }) {
  const status = campaignStatuses.find((value) => value === params.get("status"));
  const raw = params.get("page") ?? "";
  const page = /^\d+$/.test(raw) && Number(raw) <= 2_147_483_647 ? Number(raw) : 0;
  return { page, status };
}

export function adminCampaignHref(page: number, status?: CampaignStatus) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (page) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin/flash-sales?${query}` : "/admin/flash-sales";
}
