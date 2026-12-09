"use client";

import { Suspense, use } from "react";
import Composer from "@/components/Composer";

export default function CreatePost({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense>
      <Composer id={id} />
    </Suspense>
  );
}
