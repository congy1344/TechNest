import { Badge } from "@/components/ui/badge";
import { campaignStatusLabels } from "@/lib/flash-sale/admin";

export function CampaignStatus({ status }: { status: keyof typeof campaignStatusLabels }) {
  const variant = status === "ACTIVE" ? "success" : status === "UPCOMING" ? "warning" : "secondary";
  const dot = status === "ACTIVE" ? "bg-emerald-500" : status === "UPCOMING" ? "bg-amber-500" : "bg-muted-foreground";
  return (
    <Badge variant={variant} className="gap-1.5 px-2.5 py-0.5">
      <span aria-hidden="true" className={`size-1.5 rounded-[1px] ${dot}`} />
      {campaignStatusLabels[status]}
    </Badge>
  );
}
