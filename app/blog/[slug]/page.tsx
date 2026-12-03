import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import PostView from "../PostView";
import { getPost, posts, pick } from "../posts";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return { title: "Blog" };
  const lang = (await cookies()).get("site-language")?.value === "zh" ? "zh" : "en";
  return { title: pick(post.title, lang), description: pick(post.summary, lang) };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return notFound();
  const others = posts.filter((p) => p.slug !== post.slug).slice(0, 2);
  return <PostView post={post} others={others} />;
}