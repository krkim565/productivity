import type { ComponentProps } from "react";

/** A text, number or time input with the app's input style. `className` adds to it (e.g. a width). */
export default function Input({ className = "", ...props }: ComponentProps<"input">) {
  return (
    <input
      {...props}
      className={
        "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 placeholder:text-zinc-400 " +
        `focus:border-raspberry-500 focus:outline-none focus:ring-2 focus:ring-raspberry-200 ${className}`
      }
    />
  );
}
