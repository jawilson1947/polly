import type { Metadata } from "next";
import { INFO } from "@/components/site/info";

export const metadata: Metadata = { title: "Support · Polly", description: "How to get help with Polly." };

const { title, body: Body } = INFO.support;

export default function Page() {
  return (
    <>
      <h1>{title}</h1>
      <Body />
    </>
  );
}
