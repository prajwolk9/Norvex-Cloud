import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact Norvex Cloud with questions about projects, training or your account.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}