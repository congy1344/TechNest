import { Badge } from "@/components/ui/badge";
import { campaignStatusLabels } from "@/lib/flash-sale/admin";

export function CampaignStatus({ status }: { status: keyof typeof campaignStatusLabels }) {
  return (
    <Badge variant={status === "ENDED" ? "outline" : "secondary"} className={status === "ACTIVE" ? "bg-success/10 text-success" : undefined}>
      {campaignStatusLabels[status]}
    </Badge>
  );
}
