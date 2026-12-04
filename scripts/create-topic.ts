import "dotenv/config";
import { assertTestnets } from "@/config";
import { createTopic } from "@/lib/hcs";
import { setEnv } from "./_env";
assertTestnets();
createTopic("latch-decisions").then((t) => {
  console.log("HCS topic:", t, `https://hashscan.io/testnet/topic/${t}`);
  setEnv({ HCS_TOPIC: t });
  process.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
