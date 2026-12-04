import { pythSource } from "@/lib/sources";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const asset = new URL(req.url).searchParams.get("asset") ?? "hbar";
  try {
    const o = await pythSource.getSpot(asset);
    return Response.json({ asset, price: o.price, conf: o.conf, publishTime: o.publishTime });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
