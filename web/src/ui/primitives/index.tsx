import * as React from "react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

type ButtonProps = ComponentPropsWithoutRef<"button">;
type LinkProps = ComponentPropsWithoutRef<"a"> & { href: string };
type TextFieldProps = Omit<ComponentPropsWithoutRef<"input">, "type"> & {
  label: string;
  type?: "text" | "email" | "password" | "search" | "tel" | "url" | "number" | "time";
};

export function Button({ className = "", type = "button", ...props }: ButtonProps) {
  return <button {...props} className={`ui-button ${className}`} type={type} />;
}

export function ButtonLink({ className = "", ...props }: LinkProps) {
  return <a {...props} className={`ui-button ${className}`} />;
}

export function Card({ className = "", ...props }: ComponentPropsWithoutRef<"div">) {
  return <div {...props} className={`ui-card ${className}`} />;
}

export function TextField({ label, id, className = "", type = "text", ...props }: TextFieldProps) {
  const generatedId = React.useId();
  const inputId = id ?? generatedId;
  return (
    <div className="ui-field">
      <label htmlFor={inputId}>{label}</label>
      <input {...props} id={inputId} className={`ui-input ${className}`} type={type} />
    </div>
  );
}

export function StatValue({ children }: { children: ReactNode }) {
  return <span className="ui-stat" role="status" aria-live="polite">{children}</span>;
}
