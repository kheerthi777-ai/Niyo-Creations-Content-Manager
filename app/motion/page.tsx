"use client";

import { Suspense } from "react";
import MotionStudio from "@/components/MotionStudio";
import { TopBar } from "@/components/Shell";

export default function MotionPage() {
  return (
    <div className="page" style={{ maxWidth: 1480 }}>
      <TopBar />
      <div className="hero-head" style={{ marginBottom: 18 }}>
        <div className="eyebrow">Motion</div>
        <h1>
          Stills that <i>breathe</i>.
        </h1>
      </div>
      <Suspense>
        <MotionStudio />
      </Suspense>
    </div>
  );
}
