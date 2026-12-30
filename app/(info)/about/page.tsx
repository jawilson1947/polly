import type { Metadata } from "next";
import { INFO } from "@/components/site/info";

export const metadata: Metadata = { title: "About Polly", description: "What Polly is, how it works and who runs it." };

const { title, body: Body } = INFO.about;

export default function Page() {
  return (
    <>
      <h1>{title}</h1>
      <Body />
    </>
  );
}
