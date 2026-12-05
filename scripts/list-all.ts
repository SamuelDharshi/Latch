// List every currency corridor that has no live product yet. Rule 1 still decides; refusals go to HCS.
import "dotenv/config";
import { assertTestnets } from "@/config";
import { listerCycle } from "@/agent/lister";
assertTestnets();
listerCycle().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
