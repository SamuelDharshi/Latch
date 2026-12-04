// Small helper: upsert KEY=value lines in .env so later scripts and the app pick them up.
import fs from "node:fs";
import path from "node:path";
export function setEnv(updates: Record<string, string>) {
  const file = path.join(process.cwd(), ".env");
  let txt = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  for (const [k, v] of Object.entries(updates)) {
    const re = new RegExp(`^${k}=.*$`, "m");
    txt = re.test(txt) ? txt.replace(re, `${k}=${v}`) : `${txt.trimEnd()}\n${k}=${v}\n`;
    process.env[k] = v;
  }
  fs.writeFileSync(file, txt);
  console.log("updated .env:", Object.keys(updates).join(", "));
}
