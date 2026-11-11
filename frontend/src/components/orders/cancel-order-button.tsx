"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/auth/auth-provider";

export function CancelOrderButton({ code, userId }: { code: string; userId: number }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const submitting = useRef(false);
  const orderKey = ["order", userId, code] as const;
  const cancel = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST("/api/orders/{code}/cancel", { params: { path: { code } } });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
    onSuccess: async (order) => {
      await queryClient.cancelQueries({ queryKey: orderKey });
      queryClient.setQueryData(orderKey, order);
      setOpen(false);
      toast.success("Đã hủy đơn hàng");
      await queryClient.invalidateQueries({ queryKey: ["orders", userId] });
    },
    onError: async (error) => {
      toast.error(error instanceof ApiError ? error.message : "Không thể kết nối. Vui lòng thử lại.");
      if (error instanceof ApiError && error.status === 409) {
        setOpen(false);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: orderKey }),
          queryClient.invalidateQueries({ queryKey: ["orders", userId] }),
        ]);
      }
    },
    onSettled: () => { submitting.current = false; },
  });

  return (
    <AlertDialog open={open} onOpenChange={(nextOpen) => { if (!submitting.current) setOpen(nextOpen); }}>
      <AlertDialogTrigger render={<Button variant="outline" className="min-h-11 rounded-full px-6 transition-none" />}>Hủy đơn</AlertDialogTrigger>
      <AlertDialogContent className="motion-reduce:animate-none">
        <AlertDialogHeader>
          <AlertDialogTitle>Hủy đơn hàng này?</AlertDialogTitle>
          <AlertDialogDescription>Bạn có chắc muốn hủy đơn {code}? Thao tác này không thể hoàn tác.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={cancel.isPending} className="min-h-11 rounded-full px-4 transition-none">Giữ đơn hàng</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={cancel.isPending} aria-busy={cancel.isPending} className="min-h-11 rounded-full px-4 transition-none" onClick={() => {
            if (submitting.current) return;
            submitting.current = true;
            cancel.mutate();
          }}>{cancel.isPending ? "Đang hủy…" : "Xác nhận hủy"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
