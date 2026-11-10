import Link from "next/link";
import { PackageIcon } from "@phosphor-icons/react/ssr";

export default function ProductNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col items-center px-4 py-20 text-center md:px-8">
      <PackageIcon weight="duotone" aria-hidden="true" className="mb-6 size-10 text-muted-foreground" />
      <h1 className="text-[32px] leading-tight font-bold tracking-tight">Không tìm thấy sản phẩm</h1>
      <p className="mt-4 max-w-md leading-relaxed text-muted-foreground">Sản phẩm bạn đang tìm có thể đã ngừng bán hoặc đường dẫn chưa đúng. Hãy khám phá những sản phẩm khác nhé.</p>
      <Link href="/products" className="mt-8 inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">Xem tất cả sản phẩm</Link>
    </main>
  );
}
