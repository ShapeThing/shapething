import { chromium } from "playwright";
const base = "http://localhost:8000/documentation/shacl-renderer/widgets/";
const kinds = [
  "shacl-ui/editors",
  "shacl-ui/viewers",
  "shapething/editors",
  "shapething/viewers",
  "shapething/facets",
  "shapething/groups",
  "shacl-core/groups",
];
const browser = await chromium.launch();
const page = await browser.newPage();
const links = [];
for (const k of kinds) {
  await page.goto(base + k);
  links.push(...(await page.$$eval(".widget-list li > a", (as) => as.map((a) => a.href))));
}
await Promise.all(
  [0, 1, 2, 3, 4].map(async (w) => {
    const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    for (let i = w; i < links.length; i += 5) {
      await p.goto(links[i]);
      await p.waitForTimeout(4000);
      await p.locator(".example").screenshot({
        path: `/tmp/claude-1000/s/424472622743/scratchpad/shots/${links[i].split("/").slice(-2).join("--")}.png`,
      });
    }
  }),
);
await browser.close();
