import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import s from "./ui.module.css";

interface Look {
  /** main: the one thing to do here. plain: everything else. quiet: small helpers. */
  kind?: "main" | "plain" | "quiet";
  icon?: LucideIcon;
  /** Only the icon shows; the text becomes its name. */
  bare?: boolean;
  children: ReactNode;
}

const classes = (kind: Look["kind"], bare: boolean | undefined, more: string | undefined) => [s.button, s[kind ?? "plain"], bare ? s.bare : "", more ?? ""].filter(Boolean).join(" ");

function Inside({ icon: Icon, bare, children }: Pick<Look, "icon" | "bare" | "children">) {
  return (
    <>
      {Icon ? <Icon size={18} strokeWidth={2} aria-hidden="true" /> : null}
      {bare ? null : <span className={s.label}>{children}</span>}
    </>
  );
}

export function Button({ kind, icon, bare, children, className, type = "button", ...rest }: Look & Omit<ComponentProps<"button">, "children">) {
  const name = bare && typeof children === "string" ? { "aria-label": children, title: children } : {};
  return (
    <button type={type} className={classes(kind, bare, className)} {...name} {...rest}>
      <Inside icon={icon} bare={bare}>
        {children}
      </Inside>
    </button>
  );
}

export function ButtonLink({ kind, icon, bare, children, className, ...rest }: Look & Omit<ComponentProps<typeof Link>, "children">) {
  return (
    <Link className={classes(kind, bare, className)} {...rest}>
      <Inside icon={icon} bare={bare}>
        {children}
      </Inside>
    </Link>
  );
}
