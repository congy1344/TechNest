"use client";

import { Suspense, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, useAuth } from "@/lib/auth/auth-provider";
import { safeNext } from "@/lib/auth/safe-next";
import { loginSchema, type LoginInput } from "@/lib/auth/schemas";

function LoginForm() {
  const { login, status } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const submitting = useRef(false);
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const pending = isSubmitting || status === "loading";

  async function onSubmit(input: LoginInput) {
    if (submitting.current) return;
    submitting.current = true;
    clearErrors();
    try {
      await login(input);
      router.replace(safeNext(next));
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409) {
          setError("email", { message: error.message }, { shouldFocus: true });
        } else if (error.status === 400 && Object.keys(error.errors).length) {
          for (const field of ["email", "password"] as const) {
            if (error.errors[field]) setError(field, { message: error.errors[field] });
          }
          setError("root", { message: error.message });
        } else {
          setError("root", { message: error.message });
        }
      } else {
        setError("root", { message: "Không thể kết nối. Vui lòng thử lại." });
      }
    } finally {
      submitting.current = false;
    }
  }

  return (
    <section aria-labelledby="login-title" className="space-y-8">
      <div className="space-y-3">
        <h1 id="login-title" className="text-[32px] leading-[1.1] font-bold tracking-tight">
          Đăng nhập
        </h1>
        <p className="leading-relaxed text-muted-foreground">Chào mừng bạn quay lại TechNest</p>
      </div>
      <form noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="space-y-6" aria-busy={pending}>
        <div className="space-y-2">
          <Label htmlFor="login-email">Email</Label>
          <Input
            {...register("email")}
            id="login-email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            disabled={pending}
            className="h-11 transition-none"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "login-email-error" : undefined}
          />
          {errors.email && <p id="login-email-error" role="alert" className="text-sm text-destructive">{errors.email.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="login-password">Mật khẩu</Label>
          <PasswordInput
            {...register("password")}
            id="login-password"
            autoComplete="current-password"
            required
            disabled={pending}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "login-password-error" : undefined}
          />
          {errors.password && <p id="login-password-error" role="alert" className="text-sm text-destructive">{errors.password.message}</p>}
        </div>
        {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
        <Button
          type="submit"
          disabled={pending}
          className="h-11 w-full rounded-full px-6 transition-[transform,opacity] duration-(--duration-fast) ease-(--ease-out-soft) motion-reduce:transform-none motion-reduce:transition-none"
        >
          {pending ? "Đang xử lý…" : "Đăng nhập"}
        </Button>
      </form>
      <Link
        href={next === null ? "/register" : `/register?${new URLSearchParams({ next })}`}
        className="inline-flex min-h-11 items-center text-sm text-accent-foreground underline-offset-4 hover:underline focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        Chưa có tài khoản? Đăng ký
      </Link>
    </section>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<p role="status" className="flex min-h-[400px] items-center text-muted-foreground">Đang tải biểu mẫu…</p>}>
      <LoginForm />
    </Suspense>
  );
}
