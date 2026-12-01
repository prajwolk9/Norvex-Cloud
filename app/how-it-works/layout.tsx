import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "How it works",
  description: "From training and trial tasks to quality checks and payment: how projects work at Norvex Cloud.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}