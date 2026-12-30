#!/usr/bin/env node
// Screenshots of one story's screens, for a reviewer who looks at them (the story reviewer, the Designer). Opens the built
// kit/flow-<slug>.html in headless Chromium and saves each step's frames as PNGs at 1x:
//   <kit>/.shots/<slug>/step-<n>-<frame>.png   (frame: phone, desktop, a game frame's data-platform, or its number in the step)
// One picture per frame. A frame that cuts off its content is shot at its full height instead, as
// step-<n>-<frame>-full.png, with a dashed line where the frame really ends, and the command names it with how much is
// hidden. page-phone.png is the top of the story page itself in a phone-wide window. It also reports what a picture can't
// show: steps with no frame and steps with no phone frame when the kit covers phones (unless the step says why), and the fingerprint of the screens
// (validate.mjs reviewedAs) that a design review records.
// The folder carries its own .gitignore, so shots never land in a commit. Needs Playwright and its browser; without
// them it says how to install them and exits 0, so nothing that calls it breaks. The fingerprint then starts with
// "unseen", which the build shows for as long as that review stands.
//   node <plugin>/assets/shots.mjs <kit dir> <slug> [--steps 3,5 | --changed] [--dark] [--as-seen]
// --steps takes pictures of those steps only; --changed, of the steps that changed since the story's last design review
// (every step when no review named its steps).
//   node <plugin>/assets/shots.mjs <kit dir> <slug> --sent-back "<arrangement>" "<why>"   see sendBack below
// --as-seen keeps a frame that cuts off its content as a person first sees it: what a picture reviewer judges.
// KITFLOW_CHROME=<path> launches that Chromium instead of Playwright's own (a cloud image with its browser elsewhere).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { adapterErrors, loadAdapters } from "./adapters.mjs";
import { expandScreens, PICTURES, readParts, readScreens } from "./screens.mjs";
import { coversPhone, drawPage, frontmatter, partlyReviewedAs, readDesignReviews, refuseUnknownOptions, reviewedAs, sinceReview } from "./validate.mjs";

// Desktop frames are drawn at the kit's real width, so the page needs room for the widest one.
export const VIEWPORT = { width: 1600, height: 1000 };
export const PHONE = { width: 390, height: 844 };
const FRAMES = ".frame, .shot-frame";
const PAGE_SHOT_HEIGHT = 2400;

// Makes a frame taller until nothing inside it is cut off, and says how many pixels it hid. Runs in the page.
function uncrop(frame) {
  const cut = () => Math.max(0, ...[frame, ...frame.querySelectorAll("*")]
    .filter((e) => { const s = getComputedStyle(e); return e.clientHeight && /hidden|auto|scroll|clip/.test(s.overflowY) && s.webkitLineClamp === "none"; })
    .map((e) => e.scrollHeight - e.clientHeight));
  const edge = frame.offsetHeight;
  let hidden = 0;
  for (let i = 0; i < 4 && cut() > 4; i++) {
    const more = cut();
    frame.style.height = `${frame.offsetHeight + more}px`;
    hidden += more;
  }
  if (hidden) {
    const line = document.createElement("div");
    line.style.cssText = `position:absolute;left:0;right:0;top:${edge}px;border-top:2px dashed #e0218a;z-index:99999;pointer-events:none`;
    if (getComputedStyle(frame).position === "static") frame.style.position = "relative";
    frame.append(line);
  }
  return hidden;
}

export function frameName(className = "", index = 0, platform = "") {
  if (platform) return platform;
  const c = ` ${className} `;
  if (c.includes(" phone ")) return "phone";
  if (c.includes(" desktop ") || c.includes(" window ")) return "desktop";
  return String(index + 1);
}

function loadPlaywright(kitDir) {
  for (const from of [join(resolve(kitDir), "noop.js"), join(process.cwd(), "noop.js"), import.meta.url]) {
    try { return createRequire(from)("playwright"); } catch { /* next */ }
  }
  return null;
}

export async function shoot(kitDir, slug, { dark = false, only = null, changed = false, asSeen = false, playwright = loadPlaywright(kitDir) } = {}) {
  // Old pictures in the story's folder in .shots are removed below, so its name must be a name: never a path to somewhere else.
  if (/[\\/]/.test(slug) || /^\.*$/.test(slug)) throw new Error(`"${slug}" is not a story's name: give the part after flow- in its file name, such as export-room`);
  const page = join(kitDir, `flow-${slug}.html`);
  if (!existsSync(page)) throw new Error(`${page} not found; run node ${join(kitDir, "build.mjs")} first`);
  const src = join(kitDir, "src", `flow-${slug}.html`);
  await loadAdapters(kitDir);
  const kit = readParts(kitDir);
  const bases = readScreens(kitDir, kit);
  const { html, uses } = existsSync(src) ? drawPage(kitDir, `flow-${slug}.html`, { screens: bases, kit }) : expandScreens(readFileSync(page, "utf8"), bases);
  if (adapterErrors(kitDir).length) throw new Error(adapterErrors(kitDir).join("\n"));
  // A review nobody had pictures for saw no screen, so what changed is counted from the last one that did.
  const reviews = readDesignReviews(kitDir, slug), review = reviews.findLast((r) => !r.unseen), last = review?.screens;
  const blind = reviews.length > 0 && Boolean(reviews.at(-1).unseen);
  const drawn = (html.match(/<section\b[^>]*\bclass="[^"]*\bstep\b/gi) ?? []).length;
  const beyond = (only ?? []).filter((n) => n > drawn);
  if (beyond.length) throw new Error(`${slug} has ${drawn} step(s), so there is no step ${beyond.join(", ")}`);
  const screens = only && !changed ? partlyReviewedAs(html, uses, only, last) : reviewedAs(html, uses);
  const since = changed ? { ...sinceReview(html, uses, last), blind } : null;
  if (since?.same || since?.known) only = since.changed;
  if (!playwright) return { skipped: "Playwright is not installed: npm install --no-save playwright@1.63.0 && npx playwright install chromium", files: [], screens, since };
  if (only && !only.length) return { files: [], screens, since, noFrame: [], noPhone: [], cutOff: [], sideways: 0 };
  const phoneKit = coversPhone(frontmatter(join(kitDir, "kit.brief.md")) ?? {});
  // Before the old pictures go: a browser that can't start leaves them.
  let browser;
  try {
    browser = await playwright.chromium.launch({ timeout: 60000, ...(process.env.KITFLOW_CHROME ? { executablePath: process.env.KITFLOW_CHROME } : {}) });
  } catch (e) {
    return { skipped: `Playwright's browser could not start (${e.message.split("\n")[0]}). If it isn't installed: npx playwright install chromium`, files: [], screens, since };
  }
  const out = join(kitDir, ".shots", slug);
  let files = [];
  const noFrame = [];
  const noPhone = [];
  const cutOff = [];
  let sideways = 0, fresh = "";
  try {
    mkdirSync(join(kitDir, ".shots"), { recursive: true });
    writeFileSync(join(kitDir, ".shots", ".gitignore"), "*\n");
    // Taken beside the old ones, which stay until every new one is there.
    fresh = mkdtempSync(join(kitDir, ".shots", ".new-"));
    const tab = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1, colorScheme: dark ? "dark" : "light" });
    await tab.goto(pathToFileURL(page).href);
    await tab.evaluate((scheme) => { document.documentElement.style.colorScheme = scheme; }, dark ? "dark" : "light");
    // The bar that follows the reader would stand over the frames in every picture.
    await tab.addStyleTag({ content: ".sp-bar,.kit-bar{position:static!important}.sp-on .step .pl-off{display:revert!important}" });
    const steps = await tab.$$("section.step");
    for (const [s, step] of steps.entries()) {
      if (only && !only.includes(s + 1)) continue;
      const frames = await step.$$(FRAMES);
      const seen = {};
      if (!frames.length) { if (!await step.getAttribute("data-no-screen")) noFrame.push(s + 1); continue; }
      for (const [f, frame] of frames.entries()) {
        let name = frameName(await frame.getAttribute("class"), f, await frame.getAttribute("data-platform"));
        seen[name] = (seen[name] ?? 0) + 1;
        if (seen[name] > 1) name += `-${seen[name]}`;
        await frame.scrollIntoViewIfNeeded();
        const hidden = asSeen ? 0 : await frame.evaluate(uncrop);
        if (hidden) cutOff.push(`step ${s + 1} ${name} (${hidden}px)`);
        const file = join(fresh, `step-${s + 1}-${name}${hidden ? "-full" : ""}${dark ? "-dark" : ""}.png`);
        await frame.screenshot({ path: file, animations: "disabled" });
        files.push(file);
      }
      if (phoneKit && !seen.phone && !await step.getAttribute("data-only")) noPhone.push(s + 1);
    }
    // A new tab, so the page starts at its top (a reload keeps the scroll).
    const small = await browser.newPage({ viewport: PHONE, deviceScaleFactor: 1, colorScheme: dark ? "dark" : "light" });
    await small.goto(pathToFileURL(page).href);
    await small.evaluate((scheme) => { document.documentElement.style.colorScheme = scheme; }, dark ? "dark" : "light");
    const size = await small.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
    if (size.w > PHONE.width) sideways = size.w;
    const phone = join(fresh, `page-phone${dark ? "-dark" : ""}.png`);
    await small.screenshot({ path: phone, fullPage: true, clip: { x: 0, y: 0, width: PHONE.width, height: Math.min(size.h, PAGE_SHOT_HEIGHT) }, animations: "disabled" });
    files.push(phone);
    // The other theme's pictures stay, and with --steps those of the steps not taken now.
    mkdirSync(out, { recursive: true });
    for (const name of readdirSync(out)) {
      const step = Number(name.match(/^step-(\d+)-/)?.[1]);
      if (/-dark\.png$/.test(name) === dark && !(only && step && step <= drawn && !only.includes(step))) rmSync(join(out, name), { recursive: true, force: true });
    }
    files = files.map((f) => { const to = join(out, basename(f)); renameSync(f, to); return to; });
  } finally {
    if (fresh) rmSync(fresh, { recursive: true, force: true });
    await browser.close();
  }
  return { files, screens, since, noFrame, noPhone, cutOff, sideways };
}

// An arrangement the picture reviewer turned down: one small picture and the reason stay, and its drawing leaves the
// story's source, so no agent reads or edits it again. A drawing another one is made from (like, or a piece) stays.
export async function sendBack(kitDir, slug, name, why, playwright = loadPlaywright(kitDir)) {
  if (/[\\/]/.test(slug)) throw new Error(`"${slug}" is not a story's name`);
  const src = join(kitDir, "src", `flow-${slug}.html`), page = join(kitDir, `flow-${slug}.html`);
  for (const f of [src, page]) if (!existsSync(f)) throw new Error(`${f} not found`);
  const attr = (v) => v.replace(/\s+/g, " ").trim().replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  const html = readFileSync(src, "utf8");
  const tags = [...html.matchAll(/<kit-screen\b(?:"[^"]*"|[^">])*>/gi)].filter((m) => /\sarrangement="/.test(m[0]));
  const open = tags.find((m) => m[0].includes(` arrangement="${name}"`));
  if (!open) throw new Error(`no arrangement "${name}" in ${src}; there is ${tags.map((m) => m[0].match(/\sarrangement="([^"]*)"/)[1]).join(", ") || "none"}`);
  const end = html.indexOf("</kit-screen>", open.index) + "</kit-screen>".length;
  const drawing = html.slice(open.index, end), rest = html.slice(0, open.index) + html.slice(end);
  const uses = open[0].match(/\suse="([^"]*)"/)?.[1];
  const needed = rest.includes(` like="${name}"`) || [...drawing.matchAll(/<kit-piece\b[^>]*\sname="([^"]*)"/gi)].some((m) => rest.includes(`<kit-piece use="${m[1]}"`));
  const put = (tag) => writeFileSync(src, html.slice(0, open.index) + tag + html.slice(needed || !playwright ? open.index + open[0].length : end));
  const marked = open[0].replace(/\ssent-back="[^"]*"/, "").replace(/>$/, () => ` sent-back="${attr(why)}">`);
  if (needed || !playwright) { put(marked); return { kept: needed ? "another arrangement is made from it" : "no Playwright here to take its picture" }; }
  const browser = await playwright.chromium.launch({ timeout: 60000, ...(process.env.KITFLOW_CHROME ? { executablePath: process.env.KITFLOW_CHROME } : {}) });
  try {
    const tab = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 });
    await tab.goto(pathToFileURL(page).href);
    await tab.addStyleTag({ content: ".sp-bar,.kit-bar{position:static!important}.sp-on .step .pl-off{display:revert!important}" });
    const frames = tab.locator("section.step .frame").and(tab.locator(`[data-arrangement=${JSON.stringify(name)}]`));
    if (!await frames.count()) throw new Error(`${page} doesn't draw "${name}" yet; build first`);
    const phone = frames.and(tab.locator(".phone")), frame = (await phone.count() ? phone : frames).first(), kind = await phone.count() ? "phone" : "desktop";
    if (kind === "desktop") await frame.evaluate((e) => { e.style.zoom = ".6"; });
    const file = `${slug}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "way"}-${kind}.jpg`;
    mkdirSync(join(kitDir, "src", PICTURES), { recursive: true });
    await frame.screenshot({ path: join(kitDir, "src", PICTURES, file), type: "jpeg", quality: 55, animations: "disabled" });
    put(`<kit-screen${uses ? ` use="${uses}"` : ""} arrangement="${name}" sent-back="${attr(why)}" picture="${file}"></kit-screen>`);
    return { file: join(kitDir, "src", PICTURES, file), less: drawing.length };
  } finally { await browser.close(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const back = args.indexOf("--sent-back");
  if (back >= 0) {
    const [, name, why] = args.splice(back, 3);
    if (args.length !== 2 || !name || !why) { console.error('usage: node shots.mjs <kit dir> <slug> --sent-back "<arrangement>" "<why>"'); process.exit(1); }
    try {
      const r = await sendBack(args[0], args[1], name, why);
      console.log(r.kept ? `"${name}" is marked as sent back; its drawing stays, because ${r.kept}` : `"${name}" is now a picture, ${r.file}; ${r.less} letters of drawing left the story`);
    } catch (e) { console.error(`shots: ${e.message}`); process.exit(1); }
    process.exit(0);
  }
  refuseUnknownOptions(args, ["--steps", "--changed", "--dark", "--as-seen"]);
  const at = args.indexOf("--steps");
  const only = at < 0 ? null : args.splice(at, 2)[1]?.split(",").map(Number) ?? [NaN];
  const [kitDir, slug] = args.filter((a) => !a.startsWith("--"));
  if (!kitDir || !slug || only?.some((n) => !Number.isInteger(n) || n < 1)) { console.error("usage: node shots.mjs <kit dir> <slug> [--steps 3,5 | --changed] [--dark] [--as-seen]"); process.exit(1); }
  try {
    const r = await shoot(kitDir, slug, { dark: args.includes("--dark"), changed: args.includes("--changed"), asSeen: args.includes("--as-seen"), only });
    if (r.since?.blind) console.log("the last design review had no pictures, so it is not counted");
    if (r.since) console.log(
      r.since.same ? "changed: nothing since the last design review"
      : !r.since.known ? "changed: no design review names its steps yet, so this is every step"
      : `changed since the last design review: ${r.since.changed.length ? `step ${r.since.changed.join(", ")}` : "no step's screen; a step was dropped or moved"}${r.since.fresh.length ? `\nnew, so a fresh reviewer looks before the owner: step ${r.since.fresh.join(", ")}${r.since.screens.length ? ` (${r.since.screens.join(", ")})` : ""}` : ""}`);
    if (r.skipped) console.log(`shots: skipped. ${r.skipped}`);
    else {
      for (const f of r.files) console.log(f);
      console.log(`shots: ${r.files.length} file(s) of ${slug}`);
      if (r.noFrame.length) console.log(`no screen drawn: step ${r.noFrame.join(", ")}`);
      if (r.noPhone.length) console.log(`no phone frame, and the kit covers phones: step ${r.noPhone.join(", ")}`);
      if (r.cutOff.length) console.log(`content cut off below the frame: ${r.cutOff.join(", ")}; if the step needs it, bring it inside the frame (a toast, a dialog) or make room with height-desktop or height-phone on <kit-screen> (a long list)`);
      if (r.sideways) console.log(`the story page is ${r.sideways}px wide in a ${PHONE.width}px phone window, so it scrolls sideways`);
    }
    console.log(`screens: ${r.skipped ? "unseen " : ""}${r.screens}`);
  } catch (e) {
    console.error(`shots: ${e.message}`);
    process.exit(1);
  }
}
