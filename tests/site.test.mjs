import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Script } from "node:vm";

const site = new URL("../site/", import.meta.url);
const origin = "https://kinlink.eachroot.org/";
const read = file => readFileSync(new URL(file, site), "utf8");

function filesUnder(dir = "") {
  return readdirSync(new URL(dir, site), { withFileTypes: true }).flatMap(entry => {
    const name = dir + entry.name;
    if (entry.isDirectory()) return filesUnder(name + "/");
    assert.ok(entry.isFile(), name);
    return name;
  });
}

test("the Pages artifact contains only public site files", () => {
  assert.deepEqual(filesUnder().sort(), [
    "assets/Inter-LICENSE.txt", "assets/InterVariable.woff2", "assets/eachroot.svg",
    "assets/icon.svg", "assets/landscape.svg", "assets/site.css", "assets/site.js",
    "favicon.ico", "index.html", "robots.txt", "share.png", "sitemap.xml", "zh/index.html",
  ].sort());
  new Script(read("assets/site.js"));
  assert.ok(read("robots.txt").includes(origin + "sitemap.xml"));
});

test("the fallback ICO contains all four advertised PNG sizes", () => {
  const icon = readFileSync(new URL("favicon.ico", site));
  assert.deepEqual([...icon.subarray(0, 6)], [0, 0, 1, 0, 4, 0]);
  const sizes = [];
  for (let i = 0; i < 4; i++) {
    const entry = 6 + 16 * i;
    const size = icon[entry];
    const length = icon.readUInt32LE(entry + 8);
    const offset = icon.readUInt32LE(entry + 12);
    assert.equal(icon[entry + 1], size);
    assert.ok(offset + length <= icon.length);
    const png = icon.subarray(offset, offset + length);
    assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
    sizes.push(size);
  }
  assert.deepEqual(sizes.sort((a, b) => a - b), [16, 32, 48, 64]);
});

for (const [lang, prefix] of [["en", ""], ["zh-CN", "zh/"]]) {
  test(lang + " metadata, relative assets, navigation and primary action", () => {
    const html = read(prefix + "index.html");
    assert.ok(html.includes(`href="https://docs.eachroot.org/${prefix}kinlink/pair.html"`));
    assert.ok(!html.includes(String.fromCodePoint(0x2197)));
    assert.ok(!html.includes("M6 18 18 6M6 6h12v12"));
    assert.ok(html.includes('property="og:image" content="' + origin + 'share.png"'));
    assert.ok(html.includes(`<html lang="${lang}">`));
    assert.ok(html.includes(`rel="canonical" href="${origin + prefix}"`));
    const icons = [...html.matchAll(/<link rel="icon" href="([^"]+)" type="([^"]+)" sizes="([^"]+)"/g)]
      .map(([, href, type, sizes]) => [new URL(href, origin + prefix).pathname, type, sizes]);
    assert.deepEqual(icons, [
      ["/favicon.ico", "image/x-icon", "16x16 32x32 48x48 64x64"],
      ["/assets/icon.svg", "image/svg+xml", "any"],
    ]);
    assert.ok(read("sitemap.xml").includes(`<loc>${origin + prefix}</loc>`));
    assert.equal(html.match(/<h1>/g)?.length, 1);
    for (const host of ["eachroot.org", "kinpin.eachroot.org"]) {
      assert.ok(html.includes(`href="https://${host}/${prefix}"`), host);
    }
    const ids = [...html.matchAll(/<[^>]*? id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ["guide", "how", "faq", "source", "copy", "language", "menu", "nav"]) {
      assert.ok(ids.includes(id), id);
    }
    for (const [, ref] of html.matchAll(/ (?:href|src)="([^"]+)"/g)) {
      if (ref.startsWith("#")) assert.ok(ids.includes(ref.slice(1)), ref);
      else if (!ref.startsWith("https://")) {
        const local = new URL(ref, "https://example.org/project/" + prefix);
        assert.ok(local.pathname.startsWith("/project/"), ref);
        const path = local.pathname.slice("/project/".length);
        assert.ok(filesUnder().includes(path.endsWith("/") || !path ? path + "index.html" : path), ref);
      }
    }
    assert.ok(html.includes(`id="language" href="${prefix ? "../" : "./zh/"}"`));
    assert.ok(html.includes('id="source">https://kinlink.eachroot.com</code>'));
    assert.doesNotMatch(html, /<script[^>]+src="https?:/);
    assert.ok(html.includes("https://github.com/eachroot/kinpage-mobile"));
    assert.ok(html.includes("https://kinpage.eachroot.org/" + prefix));
  });
}
