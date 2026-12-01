import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Code of Conduct",
  description: "The professional standards we expect from every Norvex Cloud contributor.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}