import { Badge } from "@/components/ui/badge";
import type { components } from "@/lib/api/schema";
import { statusLabel } from "@/lib/orders/status";

type OrderStatus = components["schemas"]["OrderDetail"]["status"];

const tones: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "bg-muted text-muted-foreground",
  PAID: "bg-success/10 text-success",
  CONFIRMED: "bg-accent text-accent-foreground",
  SHIPPING: "bg-accent text-accent-foreground",
  DELIVERED: "bg-success/10 text-success",
  CANCELLED: "bg-destructive/10 text-destructive",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge variant="outline" className={`h-auto border-transparent px-3 py-1 transition-none ${tones[status]}`}>{statusLabel(status)}</Badge>;
}
