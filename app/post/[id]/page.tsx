import { redirect } from "next/navigation";

export default async function OldPost({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/create/${(await params).id}`);
}
