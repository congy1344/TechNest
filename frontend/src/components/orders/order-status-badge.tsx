import { Badge } from "@/components/ui/badge";
import type { components } from "@/lib/api/schema";
import { statusLabel } from "@/lib/orders/status";

type OrderStatus = components["schemas"]["OrderDetail"]["status"];

const badgeConfig: Record<OrderStatus, { variant: "warning" | "success" | "accent" | "destructive" | "secondary"; dot: string }> = {
  PENDING_PAYMENT: { variant: "warning", dot: "bg-amber-500" },
  PAID: { variant: "success", dot: "bg-emerald-500" },
  CONFIRMED: { variant: "accent", dot: "bg-blue-600 dark:bg-blue-400" },
  SHIPPING: { variant: "accent", dot: "bg-blue-600 dark:bg-blue-400" },
  DELIVERED: { variant: "success", dot: "bg-emerald-500" },
  CANCELLED: { variant: "destructive", dot: "bg-red-500" },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { variant, dot } = badgeConfig[status];
  return (
    <Badge variant={variant} className="gap-1.5 px-2.5 py-0.5">
      <span aria-hidden="true" className={`size-1.5 rounded-[1px] ${dot}`} />
      {statusLabel(status)}
    </Badge>
  );
}
