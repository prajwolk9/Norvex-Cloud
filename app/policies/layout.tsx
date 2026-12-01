import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Policies",
  description: "Contributor policies, code of conduct and project workflow documents.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}