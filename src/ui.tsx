import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 text-[16px] font-semibold">
      <img src="/d20.svg" alt="" width={20} height={20} />
      d20campaign
    </span>
  );
}

const variants = {
  primary: "bg-fg text-deep hover:opacity-90 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]",
  secondary: "bg-raised text-fg border border-line hover:border-line-strong shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
  ghost: "text-fg2 hover:bg-raised hover:text-fg",
  danger: "text-neg hover:bg-neg/10",
};

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "h-8 px-3 text-[13px]", md: "h-9 px-4", lg: "h-11 px-5 text-[15px]" };
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
    />
  );
}

// Wraps a single input/select and styles it, so forms stay short.
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-2 text-[13px] text-fg2 [&_input,&_select]:h-10 [&_input,&_select]:rounded-[10px] [&_input,&_select]:border [&_input,&_select]:border-line [&_input,&_select]:bg-raised [&_input,&_select]:px-3 [&_input,&_select]:text-[14px] [&_input,&_select]:text-fg [&_input,&_select]:transition-colors [&_input,&_select]:outline-none [&_input,&_select]:placeholder:text-fg3 [&_input:focus,&_select:focus]:border-accent">
      {label}
      {children}
    </label>
  );
}
