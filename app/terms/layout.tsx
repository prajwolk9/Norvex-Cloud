import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "The terms for using the platform: accounts, acceptable use, projects, payment and more.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}