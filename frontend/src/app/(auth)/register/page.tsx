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
import { registerSchema, type RegisterInput } from "@/lib/auth/schemas";

function RegisterForm() {
  const { register: registerAccount, status } = useAuth();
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
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: "", fullName: "", password: "", confirmPassword: "" },
  });
  const pending = isSubmitting || status === "loading";

  async function onSubmit(input: RegisterInput) {
    if (submitting.current) return;
    submitting.current = true;
    clearErrors();
    try {
      await registerAccount(input);
      router.replace(safeNext(next));
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409) {
          setError("email", { message: error.message }, { shouldFocus: true });
        } else if (error.status === 400 && Object.keys(error.errors).length) {
          for (const field of ["email", "fullName", "password", "confirmPassword"] as const) {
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
    <section aria-labelledby="register-title" className="space-y-8">
      <h1 id="register-title" className="text-[32px] leading-[1.1] font-bold tracking-tight">
        Tạo tài khoản
      </h1>
      <form noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="space-y-6" aria-busy={pending}>
        <div className="space-y-2">
          <Label htmlFor="register-email">Email</Label>
          <Input
            {...register("email")}
            id="register-email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            disabled={pending}
            className="h-11 transition-none"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "register-email-error" : undefined}
          />
          {errors.email && <p id="register-email-error" role="alert" className="text-sm text-destructive">{errors.email.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-name">Họ và tên</Label>
          <Input
            {...register("fullName")}
            id="register-name"
            autoComplete="name"
            required
            disabled={pending}
            className="h-11 transition-none"
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={errors.fullName ? "register-name-error" : undefined}
          />
          {errors.fullName && <p id="register-name-error" role="alert" className="text-sm text-destructive">{errors.fullName.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-password">Mật khẩu</Label>
          <PasswordInput
            {...register("password")}
            id="register-password"
            autoComplete="new-password"
            required
            disabled={pending}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "register-password-error" : undefined}
          />
          {errors.password && <p id="register-password-error" role="alert" className="text-sm text-destructive">{errors.password.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-confirm-password">Nhập lại mật khẩu</Label>
          <PasswordInput
            {...register("confirmPassword")}
            id="register-confirm-password"
            autoComplete="new-password"
            required
            disabled={pending}
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={errors.confirmPassword ? "register-confirm-password-error" : undefined}
          />
          {errors.confirmPassword && <p id="register-confirm-password-error" role="alert" className="text-sm text-destructive">{errors.confirmPassword.message}</p>}
        </div>
        {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
        <Button
          type="submit"
          disabled={pending}
          className="h-11 w-full rounded-full px-6 transition-[transform,opacity] duration-(--duration-fast) ease-(--ease-out-soft) motion-reduce:transform-none motion-reduce:transition-none"
        >
          {pending ? "Đang xử lý…" : "Tạo tài khoản"}
        </Button>
      </form>
      <Link
        href={next === null ? "/login" : `/login?${new URLSearchParams({ next })}`}
        className="inline-flex min-h-11 items-center text-sm text-accent-foreground underline-offset-4 hover:underline focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        Đã có tài khoản? Đăng nhập
      </Link>
    </section>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<p role="status" className="flex min-h-[560px] items-center text-muted-foreground">Đang tải biểu mẫu…</p>}>
      <RegisterForm />
    </Suspense>
  );
}
