// Smoke test app đã build qua CDP của WebView2.
// Cách dùng:
//   1) Mở app với biến môi trường WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222
//   2) node scripts/smoke-test.mjs
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = process.env.CDP_PORT || "9222";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "smoke");
mkdirSync(outDir, { recursive: true });
const fixtures = join(root, "fixtures").replaceAll("\\", "/");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getPageTarget() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === "page" && /tauri\.localhost|localhost:1420/.test(t.url));
      if (page) return page;
    } catch {
      // app chưa lên — thử lại
    }
    await sleep(500);
  }
  throw new Error("Không tìm thấy webview trên CDP");
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error("Eval exception: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
    }
    return r.result.value;
  }
}

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};

const target = await getPageTarget();
console.log("CDP target:", target.url, "|", target.title);
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve);
  ws.addEventListener("error", reject);
});
const cdp = new CDP(ws);
await cdp.send("Runtime.enable");
await cdp.send("Log.enable");
await cdp.send("Page.enable");

// Chờ React render xong
let tabCount = 0;
for (let i = 0; i < 60; i += 1) {
  tabCount = await cdp.eval(`document.querySelectorAll('nav button').length`).catch(() => 0);
  if (tabCount === 5) break;
  await sleep(250);
}
check("Sidebar có đủ 5 tab", tabCount === 5, `tabCount=${tabCount}`);

const title = await cdp.eval(`document.title`);
check("Tiêu đề cửa sổ", title === "LocalFolio", title);

// Chụp ảnh từng tab
const tabNames = ["card-a4", "pdf-pages", "pdf-edit", "redact", "images"];
for (let i = 0; i < 5; i += 1) {
  await cdp.eval(`document.querySelectorAll('nav button')[${i}].click()`);
  await sleep(700);
  const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, `tab-${i + 1}-${tabNames[i]}.png`), Buffer.from(shot.data, "base64"));
}
check("Đã chụp ảnh 5 tab", true, "smoke/tab-1..5.png");

// Kiểm tra tab Sửa chữ PDF (index 2) render đúng màn hình chờ
await cdp.eval(`document.querySelectorAll('nav button')[2].click()`);
await sleep(400);
const editTabText = await cdp.eval(`document.querySelector('main > div:not(.hidden)')?.innerText ?? ''`);
check("Tab 'Sửa chữ PDF' hiển thị màn hình chờ thả file", editTabText.includes("Sửa chữ PDF") && editTabText.includes("Kéo file PDF vào đây"));

// Kiểm tra ô tự nhập cạnh dài tối đa ở TN4 (tab Nén & đổi ảnh, index 4)
try {
  await cdp.eval(`document.querySelectorAll('nav button')[4].click()`);
  await sleep(350);
  const hasCustom = await cdp.eval(`!!document.querySelector('#custom-edge')`);
  check("TN4: có ô tự nhập cạnh dài tối đa", hasCustom === true);
  if (hasCustom) {
    const res = await cdp.eval(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const inp = document.querySelector('#custom-edge');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      const hintOf = () => { const s = inp.closest('div').parentElement.parentElement; const ps = s.querySelectorAll('p'); return ps[ps.length - 1].innerText; };
      setter.call(inp, '1600'); inp.dispatchEvent(new Event('input', { bubbles: true })); await sleep(150);
      const hint1 = hintOf();
      const btn = [...inp.closest('div').parentElement.parentElement.querySelectorAll('button')].find((b) => b.textContent.trim() === '2560 px');
      btn.click(); await sleep(150);
      const valAfterPreset = inp.value;
      const hintPreset = hintOf();
      setter.call(inp, '99999'); inp.dispatchEvent(new Event('input', { bubbles: true })); await sleep(150);
      const hint2 = hintOf();
      const valTyped = inp.value;
      setter.call(inp, '0'); inp.dispatchEvent(new Event('input', { bubbles: true })); await sleep(150);
      const hintZero = hintOf();
      const clearBtn = inp.closest('div').parentElement.querySelector('button[title]');
      clearBtn.click(); await sleep(150);
      return { hint1, valAfterPreset, hintPreset, hint2, valTyped, hintZero, valAfterClear: inp.value, hintAfterClear: hintOf() };
    })()`);
    check("TN4: tự nhập 1600 px -> gợi ý cập nhật 'tối đa 1600 px'", res.hint1.includes("tối đa 1600 px"), res.hint1.slice(0, 110));
    check("TN4: bấm preset 2560 px -> xóa ô tự nhập, gợi ý theo 2560 px", res.valAfterPreset === "" && res.hintPreset.includes("tối đa 2560 px"), `val='${res.valAfterPreset}' hint=${res.hintPreset.slice(0, 60)}`);
    check("TN4: nhập 99999 px -> cảnh báo & kẹp dùng 30000 px", res.hint2.includes("Chỉ nhận từ 16") && res.hint2.includes("30000 px"), res.hint2.slice(0, 120));
    check("TN4: nhập 0 -> giữ nguyên kích thước gốc; nút Xóa quay lại preset 2560 px", res.hintZero.includes("Giữ nguyên kích thước gốc") && res.valAfterClear === "" && res.hintAfterClear.includes("tối đa 2560 px"), `hintZero=${res.hintZero.slice(0, 50)} afterClear=${res.hintAfterClear.slice(0, 60)}`);
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(outDir, "tab-5-images-custom-edge.png"), Buffer.from(shot.data, "base64"));
  }
} catch (e) {
  check("TN4: kiểm tra ô tự nhập cạnh dài tối đa", false, String(e));
}

// Quay lại tab 1
await cdp.eval(`document.querySelectorAll('nav button')[0].click()`);

// Gọi trực tiếp các lệnh Tauri qua IPC
const invoke = (cmd, argsExpr, optionsExpr = "undefined") =>
  cdp.eval(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${argsExpr}, ${optionsExpr})`);

try {
  const caps = await invoke("app_capabilities", "{}");
  check("IPC app_capabilities", typeof caps?.webpOutput === "boolean", JSON.stringify(caps));
} catch (e) {
  check("IPC app_capabilities", false, String(e));
}

const srcPdf = `${fixtures}/01-hop-dong-3-trang.pdf`;
try {
  const st = await invoke("stat_file", `{ path: ${JSON.stringify(srcPdf)} }`);
  check("IPC stat_file", st.size > 1000 && st.mtimeMs > 0, JSON.stringify(st));
} catch (e) {
  check("IPC stat_file", false, String(e));
}

try {
  const len = await cdp.eval(
    `(async () => { const b = await window.__TAURI_INTERNALS__.invoke('read_file', { path: ${JSON.stringify(srcPdf)} }); return b.byteLength ?? b.length; })()`,
  );
  const disk = readFileSync(srcPdf).length;
  check("IPC read_file (Raw IPC trả ArrayBuffer)", len === disk, `ipc=${len} disk=${disk}`);
} catch (e) {
  check("IPC read_file (Raw IPC trả ArrayBuffer)", false, String(e));
}

const smokeOut = `${fixtures}/_smoke_out.pdf`;
try {
  rmSync(smokeOut, { force: true });
  rmSync(`${fixtures}/_smoke_out (2).pdf`, { force: true });
  const expr = `(async () => {
    const bytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52, 10, 37, 226, 227, 207, 211, 10]);
    const a = await window.__TAURI_INTERNALS__.invoke('write_file', bytes, { headers: { 'x-path': encodeURIComponent(${JSON.stringify(smokeOut)}) } });
    const b = await window.__TAURI_INTERNALS__.invoke('write_file', bytes, { headers: { 'x-path': encodeURIComponent(${JSON.stringify(smokeOut)}) } });
    return { a, b };
  })()`;
  const w = await cdp.eval(expr);
  const ok1 = w.a.path.endsWith("_smoke_out.pdf") && existsSync(smokeOut) && readFileSync(smokeOut).length === 15;
  const ok2 = w.b.path.endsWith("_smoke_out (2).pdf") && existsSync(`${fixtures}/_smoke_out (2).pdf`);
  check("IPC write_file (Raw body + header x-path)", ok1, w.a.path);
  check("write_file không ghi đè (tự thêm ' (2)')", ok2, w.b.path);
  rmSync(smokeOut, { force: true });
  rmSync(`${fixtures}/_smoke_out (2).pdf`, { force: true });
} catch (e) {
  check("IPC write_file (Raw body + header x-path)", false, String(e));
}

try {
  const entries = await invoke("scan_images", `{ path: ${JSON.stringify(`${fixtures}/thu-muc-anh`)}, recursive: true }`);
  const unsupported = entries.filter((e) => !e.supported).length;
  check("IPC scan_images thư mục ảnh", entries.length >= 48 && unsupported >= 1, `entries=${entries.length} unsupported=${unsupported}`);
} catch (e) {
  check("IPC scan_images thư mục ảnh", false, String(e));
}

// Lỗi console / exception trong webview
const errors = cdp.events
  .filter((ev) => ev.method === "Runtime.exceptionThrown" || (ev.method === "Log.entryAdded" && ev.params.entry.level === "error") || (ev.method === "Runtime.consoleAPICalled" && ev.params.type === "error"))
  .map((ev) => JSON.stringify(ev.params).slice(0, 400));
check("Không có lỗi console/exception trong webview", errors.length === 0, errors.join(" | "));

writeFileSync(join(outDir, "report.json"), JSON.stringify({ target: target.url, results, errors }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} kiểm tra đạt.`);
ws.close();
process.exit(failed > 0 ? 1 : 0);
