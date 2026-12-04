import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What personal information we collect, why we use it and the choices you have.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}