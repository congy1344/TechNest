import { formatVnd } from "@/lib/format";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-5xl font-bold tracking-tight">TechNest</h1>
      <p className="text-muted-foreground">Đang xây dựng</p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          className="h-11 rounded-full bg-primary px-6 text-primary-foreground"
        >
          Mua ngay
        </button>
        <span className="rounded-full bg-accent px-3 py-1 text-accent-foreground">
          -15%
        </span>
        <span className="font-bold text-destructive tabular-nums">
          {formatVnd(2490000)}
        </span>
        <span className="text-success">Còn hàng</span>
      </div>
    </main>
  );
}
