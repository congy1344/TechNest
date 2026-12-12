"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { StarIcon } from "@phosphor-icons/react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/client";
import { ApiError, useAuth } from "@/lib/auth/auth-provider";

const stars = [1, 2, 3, 4, 5];
const averageFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" });

function ReviewForm({ slug, userId, onCreated }: { slug: string; userId: number; onCreated: () => void }) {
  const queryClient = useQueryClient();
  const [submitted, setSubmitted] = useState(false);
  const eligibilityKey = ["review-eligibility", slug, userId];
  const eligibility = useQuery({
    queryKey: eligibilityKey,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/reviews/{slug}/eligibility", {
        params: { path: { slug } },
        signal,
      });
      if (!data) throw new ApiError(response.status, error);
      return data;
    },
  });
  const submit = useMutation({
    mutationFn: async (body: { rating: number; comment: string }) => {
      const { data, error, response } = await api.POST("/api/reviews/{slug}", {
        params: { path: { slug } },
        body,
      });
      if (!data) throw new ApiError(response.status, error);
      return data;
    },
    onSuccess: () => {
      setSubmitted(true);
      queryClient.setQueryData(eligibilityKey, { status: "ALREADY_REVIEWED" });
      onCreated();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        queryClient.setQueryData(eligibilityKey, { status: "ALREADY_REVIEWED" });
        onCreated();
      }
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submit.isPending) return;
    const fields = new FormData(event.currentTarget);
    submit.mutate({ rating: Number(fields.get("rating")), comment: String(fields.get("comment") ?? "") });
  }

  if (submitted) return <p role="status" className="text-sm font-medium text-success">Đã gửi đánh giá của bạn.</p>;
  if (eligibility.isPending) return <p role="status" className="text-sm text-muted-foreground">Đang kiểm tra quyền đánh giá…</p>;
  if (eligibility.isError) {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-destructive">Không thể kiểm tra quyền đánh giá.</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => void eligibility.refetch()}>Thử lại</Button>
      </div>
    );
  }
  if (eligibility.data.status === "ALREADY_REVIEWED") return <p role="status" className="text-sm text-muted-foreground">Bạn đã đánh giá sản phẩm này.</p>;
  if (eligibility.data.status === "DELIVERY_REQUIRED") return <p className="text-sm text-muted-foreground">Bạn có thể đánh giá sau khi nhận sản phẩm.</p>;

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-border bg-card p-4 text-card-foreground sm:p-6">
      <fieldset disabled={submit.isPending} className="space-y-3">
        <legend className="font-semibold">Chọn số sao của bạn</legend>
        <div className="flex flex-wrap gap-2">
          {stars.map((star) => (
            <label key={star} className="flex min-h-11 min-w-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border border-border bg-card text-xs font-semibold transition-colors hover:bg-secondary/60 has-checked:border-amber-500 has-checked:bg-amber-500/12 has-checked:text-amber-700 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring dark:has-checked:text-amber-300">
              <input type="radio" name="rating" value={star} required className="sr-only" />
              <StarIcon weight="fill" aria-hidden="true" className="size-4 text-amber-500" />
              <span>{star}<span className="sr-only"> sao</span></span>
            </label>
          ))}
        </div>
        <label className="block space-y-2 text-sm font-medium">
          <span>Nhận xét (không bắt buộc)</span>
          <Textarea name="comment" rows={3} maxLength={1000} placeholder="Chia sẻ trải nghiệm của bạn với sản phẩm" />
        </label>
      </fieldset>
      {submit.isError && <p role="alert" className="text-sm text-destructive">{submit.error instanceof ApiError ? submit.error.message : "Không thể gửi đánh giá. Vui lòng thử lại."}</p>}
      <Button type="submit" disabled={submit.isPending} className="min-h-11 rounded-full px-6">{submit.isPending ? "Đang gửi…" : "Gửi đánh giá"}</Button>
    </form>
  );
}

export function ProductReviews({ slug }: { slug: string }) {
  const { status, user } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  const reviews = useQuery({
    queryKey: ["product-reviews", slug, page],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/catalog/products/{slug}/reviews", {
        params: { path: { slug }, query: { page } },
        signal,
      });
      if (!data) throw new ApiError(response.status, error);
      return data;
    },
  });
  const result = reviews.data;
  const next = `/products/${encodeURIComponent(slug)}#product-reviews`;

  function refreshReviews() {
    setPage(0);
    void queryClient.invalidateQueries({ queryKey: ["product-reviews", slug] });
  }

  return (
    <section id="product-reviews" aria-labelledby="product-reviews-title" className="max-w-3xl scroll-mt-24 space-y-5">
      <h2 id="product-reviews-title" className="text-2xl font-bold tracking-tight">Đánh giá sản phẩm</h2>
      {result && (
        <p aria-live="polite" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {result.total > 0 ? <>
            <StarIcon aria-hidden="true" weight="fill" className="size-5 text-amber-500" />
            <strong className="text-base text-foreground">{averageFormat.format(result.averageRating)}/5 sao</strong>
            <span>({result.total} lượt đánh giá)</span>
          </> : "Chưa có đánh giá cho sản phẩm này."}
        </p>
      )}
      {status === "guest" && <p className="text-sm text-muted-foreground"><Link className="font-medium text-accent-foreground underline underline-offset-4" href={`/login?next=${encodeURIComponent(next)}`}>Đăng nhập</Link> để đánh giá sản phẩm bạn đã nhận.</p>}
      {status === "authenticated" && user && <ReviewForm key={`${slug}:${user.id}`} slug={slug} userId={user.id} onCreated={refreshReviews} />}
      {reviews.isPending && <p role="status" className="text-sm text-muted-foreground">Đang tải đánh giá…</p>}
      {reviews.isError && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">Không thể tải đánh giá.</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void reviews.refetch()}>Thử lại</Button>
        </div>
      )}
      {result && result.items.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {result.items.map((review) => (
            <li key={review.id} className="space-y-2 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">Khách đã mua hàng</p>
                <time dateTime={review.createdAt} className="text-sm text-muted-foreground">{dateFormat.format(new Date(review.createdAt))}</time>
              </div>
              <span role="img" aria-label={`${review.rating} trên 5 sao`} className="flex gap-1 text-amber-500">
                {stars.map((star) => <StarIcon key={star} aria-hidden="true" weight={star <= review.rating ? "fill" : "duotone"} className={star <= review.rating ? "size-4 text-amber-500" : "size-4 text-muted-foreground/40"} />)}
              </span>
              {review.comment && <p className="leading-relaxed whitespace-pre-wrap wrap-anywhere">{review.comment}</p>}
            </li>
          ))}
        </ul>
      )}
      {result && result.total > result.pageSize && (
        <nav aria-label="Trang đánh giá" className="flex flex-wrap items-center gap-3">
          <Button variant="outline" className="min-h-11" disabled={reviews.isPlaceholderData || page === 0} onClick={() => setPage(page - 1)}>Trang trước</Button>
          <span className="text-sm text-muted-foreground">Trang {result.page + 1}</span>
          <Button variant="outline" className="min-h-11" disabled={reviews.isPlaceholderData || (page + 1) * result.pageSize >= result.total} onClick={() => setPage(page + 1)}>Trang sau</Button>
        </nav>
      )}
    </section>
  );
}
