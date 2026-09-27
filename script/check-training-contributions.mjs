import { config } from "dotenv";

config({ path: ".env.local" });
config();

const siteUrl = process.argv[2];
const token = process.env.SIGNTALK_TRAINING_ADMIN_TOKEN;
if (!siteUrl || !token) {
  process.stderr.write("Usage: node script/check-training-contributions.mjs https://<site>\n");
  process.exit(1);
}

const all = [];
for (const status of ["pending", "approved"]) {
  let offset = 0;
  while (true) {
    const url = new URL("/api/training/admin/contributions", siteUrl);
    url.searchParams.set("status", status);
    url.searchParams.set("offset", String(offset));
    const response = await fetch(url, { headers: { "x-training-admin-token": token } });
    if (!response.ok) throw new Error(`Admin list ${status}: HTTP ${response.status}`);
    const page = await response.json();
    all.push(...page.samples);
    if (page.nextOffset === null) break;
    offset = page.nextOffset;
  }
}

const contributors = new Set(all.map(sample => sample.contributorId));
process.stdout.write(`Contributors: ${contributors.size}; pending: ${all.filter(sample => sample.status === "pending").length}; approved: ${all.filter(sample => sample.status === "approved").length}\n`);
if (contributors.size < 2) {
  process.stderr.write("Need real uploads from two distinct invite holders for the transport check.\n");
  process.exitCode = 1;
}
