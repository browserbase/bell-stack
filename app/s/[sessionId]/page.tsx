import { headers } from "next/headers";
import BellWorkspace from "../../../components/bell-workspace";
import { priceLineForOperator } from "../../../server/operator-auth";

export default async function Page({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return (
    <BellWorkspace
      sessionId={sessionId}
      priceLine={priceLineForOperator(await headers())}
      demoUrl={process.env.BELL_DEMO_URL ?? "https://example.com"}
    />
  );
}
