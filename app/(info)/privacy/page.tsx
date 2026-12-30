import type { Metadata } from "next";
import { INFO } from "@/components/site/info";

export const metadata: Metadata = { title: "Privacy · Polly", description: "What Polly collects, why, and your choices." };

const { title, body: Body } = INFO.privacy;

export default function Page() {
  return (
    <>
      <h1>{title}</h1>
      <Body />
    </>
  );
}
