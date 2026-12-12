import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DevComponentsShowcase } from "@/components/dev/DevComponentsShowcase";

export const metadata: Metadata = {
  title: "Component Gallery",
};

export default function DevComponentsPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <DevComponentsShowcase />;
}
