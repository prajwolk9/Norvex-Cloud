import { redirect } from "next/navigation";

// Testimonials now live on the About page.
export default function Page() {
  redirect("/about#testimonials");
}