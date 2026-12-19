// E2E test app đã build qua CDP (WebView2 remote debugging).
// Kịch bản: mô phỏng thả file (native drag-drop event) vào từng tính năng, thao tác UI,
// chạy thật Tính năng 4 end-to-end (Rust + Channel + progress) và chụp ảnh từng bước.
//
// Cách dùng (chạy từ file, KHÔNG nhúng mã JS vào lệnh PowerShell — Windows Defender có thể báo nhầm ClickFix):
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9222"
//   Start-Process src-tauri\target\release\LocalFolio.exe
//   node scripts/e2e-test.mjs
//
// Lưu ý: các nút mở hộp thoại Save/Open gốc của Windows (Xuất PDF ở TN1/TN2/TN3, chọn file…) không được tự động hoá
// trong script này — hãy kiểm tra thủ công phần đó.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = process.env.CDP_PORT || "9222";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "smoke");
mkdirSync(outDir, { recursive: true });
const FIX = join(root, "fixtures").replaceAll("\\", "/");
const MANY = `${FIX}/thu-muc-anh`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cleanupImageOutputs() {
  for (const name of readdirSync(MANY)) {
    if (/_da-xu-ly.*\.(jpg|png|webp)$/i.test(name)) rmSync(join(MANY, name), { force: true });
  }
}
cleanupImageOutputs();

async function getPageTarget() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === "page" && /tauri\.localhost|localhost:1420/.test(t.url));
      if (page) return page;
    } catch {
      // thử lại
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
      } else if (msg.method) this.events.push(msg);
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
  async waitFor(expression, timeoutMs = 15000, label = expression) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const v = await this.eval(expression);
        if (v) return v;
      } catch {
        // thử lại
      }
      await sleep(200);
    }
    throw new Error(`Timeout chờ: ${label}`);
  }
  async shot(name) {
    const shot = await this.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(outDir, name), Buffer.from(shot.data, "base64"));
  }
}

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};

const target = await getPageTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve);
  ws.addEventListener("error", reject);
});
const cdp = new CDP(ws);
await cdp.send("Runtime.enable");
await cdp.send("Log.enable");
await cdp.send("Page.enable");
await cdp.waitFor(`document.querySelectorAll('nav button').length === 5`, 15000, "5 tab");

const clickTab = async (i) => {
  await cdp.eval(`document.querySelectorAll('nav button')[${i}].click()`);
  await sleep(350);
};
const emitDrop = (paths) =>
  cdp.eval(
    `window.__TAURI_INTERNALS__.invoke('plugin:event|emit', { event: 'tauri://drag-drop', payload: { paths: ${JSON.stringify(paths)}, position: { x: 300, y: 300 } } })`,
  );
const bodyText = () => cdp.eval(`document.body.innerText`);

/* ============================ TÍNH NĂNG 4: NÉN ẢNH ============================ */
try {
  await clickTab(4);
  await emitDrop([MANY]);
  await cdp.waitFor(`document.body.innerText.includes('51 ảnh')`, 10000, "danh sách 51 ảnh");
  check("TN4: thả thư mục -> quét đủ 51 ảnh", true);
  await cdp.shot("e2e-4a-list.png");

  await cdp.eval(`[...document.querySelectorAll('button')].find(b => b.textContent.includes('Nén & chuyển'))?.click()`);
  await sleep(250);
  await cdp.shot("e2e-4b-progress.png");
  await cdp.waitFor(`/Hoàn tất|Đã hủy giữa chừng/.test(document.body.innerText)`, 120000, "job ảnh xong");
  await sleep(400);
  await cdp.shot("e2e-4c-done.png");

  const text = await bodyText();
  const m = /(\d+)\/(\d+) ảnh xử lý thành công/.exec(text);
  check("TN4: job chạy xong qua Channel + Rayon", !!m && m[1] === "49" && m[2] === "51", m ? `${m[1]}/${m[2]}` : "không đọc được summary");
  check("TN4: báo 2 file lỗi (HEIC + file hỏng)", /2 file không xử lý được/.test(text));
  const outs = readdirSync(MANY).filter((n) => /_da-xu-ly.*\.jpg$/i.test(n));
  check("TN4: ghi đúng 49 file _da-xu-ly.jpg, không ghi đè (a + a (2))", outs.length === 49 && outs.includes("a_da-xu-ly.jpg") && outs.includes("a_da-xu-ly (2).jpg"), `outputs=${outs.length}`);
  check("TN4: file hỏng/HEIC không tạo output", !outs.some((n) => /hong|heic/i.test(n)));
} catch (e) {
  check("TN4: luồng nén ảnh E2E", false, String(e));
} finally {
  cleanupImageOutputs();
}

/* ============================ TÍNH NĂNG 1: GHÉP A4 ============================ */
try {
  await clickTab(0);
  await emitDrop([`${FIX}/anh-cccd-mat-truoc.jpg`, `${FIX}/anh-cccd-mat-sau.jpg`]);
  await cdp.waitFor(`document.querySelectorAll('svg[aria-label="Xem trước trang A4"] image').length === 2`, 12000, "preview 2 ảnh");
  const enabled = await cdp.eval(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Xuất PDF A4')); return b && !b.disabled; })()`);
  check("TN1: chuẩn hóa 2 ảnh + preview SVG hiển thị đủ 2 ảnh, nút Xuất bật", !!enabled);
  await cdp.shot("e2e-1a-card.png");

  // Thả ảnh EXIF xoay vào (thay mặt sau) -> blob chuẩn hóa phải là 900×560 (đúng chiều)
  await emitDrop([`${FIX}/anh-exif-xoay.jpg`]);
  await sleep(1200);
  const dims = await cdp.eval(`(async () => {
    const imgs = [...document.querySelectorAll('svg[aria-label="Xem trước trang A4"] image')];
    const href = imgs[imgs.length - 1].getAttribute('href');
    const im = new Image(); im.src = href; await im.decode();
    return { w: im.naturalWidth, h: im.naturalHeight, n: imgs.length };
  })()`);
  check("TN1: ảnh EXIF Orientation=6 được xoay đúng chiều khi chuẩn hóa (900×560)", dims.w === 900 && dims.h === 560, JSON.stringify(dims));
  await cdp.shot("e2e-1b-exif.png");

  // Watermark mặc định TẮT; bật lên thì preview hiện chữ mờ tiếng Việt
  const wm1 = await cdp.eval(`(() => { const root = document.querySelector('main > div:not(.hidden)'); const cb = root.querySelector('[data-watermark-panel="wm"] [data-wm-enabled]'); return { checked: cb ? cb.checked : null, texts: root.querySelectorAll('svg[aria-label="Xem trước trang A4"] text').length }; })()`);
  check("TN1: watermark mặc định TẮT (preview không có chữ mờ)", wm1.checked === false && wm1.texts === 0, JSON.stringify(wm1));
  await cdp.eval(`document.querySelector('main > div:not(.hidden) [data-watermark-panel="wm"] [data-wm-enabled]')?.click()`);
  await sleep(300);
  const wmOn = await cdp.eval(`(() => { const root = document.querySelector('main > div:not(.hidden)'); const t = root.querySelector('svg[aria-label="Xem trước trang A4"] text'); return { checked: root.querySelector('[data-watermark-panel="wm"] [data-wm-enabled]')?.checked ?? null, text: t ? t.textContent : '' }; })()`);
  check(
    "TN1: bật watermark -> preview hiện chữ mờ tiếng Việt",
    wmOn.checked === true && wmOn.text.includes("Chỉ dùng để nộp hồ sơ"),
    wmOn.text.slice(0, 48),
  );
  await cdp.shot("e2e-1c-watermark.png");
} catch (e) {
  check("TN1: luồng ghép A4 E2E", false, String(e));
}

/* ============================ TÍNH NĂNG 2: CHỈNH TRANG PDF ============================ */
try {
  await clickTab(1);
  await emitDrop([`${FIX}/01-hop-dong-3-trang.pdf`, `${FIX}/02-xoay-90.pdf`]);
  await cdp.waitFor(`document.body.innerText.includes('Xuất PDF (5 trang)')`, 15000, "nạp 2 PDF = 5 trang");
  const wm2 = await cdp.eval(`(() => { const root = document.querySelector('main > div:not(.hidden)'); const cb = root.querySelector('[data-watermark-panel="wm-pages"] [data-wm-enabled]'); return { present: !!cb, checked: cb ? cb.checked : null, text: root.querySelector('#wm-pages-text')?.value ?? '' }; })()`);
  check(
    "TN2: có bật/tắt watermark khi xuất/tách PDF, mặc định TẮT",
    wm2.present && wm2.checked === false && wm2.text.includes("Chỉ dùng để nộp hồ sơ"),
    `present=${wm2.present} checked=${wm2.checked}`,
  );
  await sleep(1800); // chờ thumbnail render
  const thumbs = await cdp.eval(`document.querySelectorAll('canvas').length`);
  check("TN2: pdf.js nạp 2 file, render thumbnail (5 canvas)", thumbs >= 5, `canvas=${thumbs}`);
  await cdp.shot("e2e-2a-pages.png");

  // Xoay trang 1 + xóa trang cuối
  await cdp.eval(`document.querySelector('button[title="Xoay phải 90°"]').click()`);
  await sleep(250);
  await cdp.eval(`[...document.querySelectorAll('button[title="Xóa trang"]')].pop().click()`);
  await sleep(300);
  const afterEdit = await bodyText();
  check("TN2: xoay + xóa trang cập nhật danh sách (còn 4 trang)", afterEdit.includes("Xuất PDF (4 trang)"));

  // Validate khoảng trang
  await cdp.eval(`(() => {
    const inp = document.querySelector('input[aria-label="Khoảng trang cần tách"]');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(inp, '1-3, 99');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(200);
  await cdp.eval(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Tách PDF')?.click()`);
  await sleep(300);
  const splitErr = await bodyText();
  check("TN2: báo lỗi khoảng trang vượt quá số trang", splitErr.includes("chỉ có 4 trang"));

  // PDF mã hóa (cấm copy, không mật khẩu mở) phải bị chặn
  await emitDrop([`${FIX}/06-cam-copy.pdf`]);
  await cdp.waitFor(`document.body.innerText.includes('có mã hóa/bảo vệ')`, 10000, "chặn PDF mã hóa");
  const t1 = await bodyText();
  check("TN2: chặn PDF mã hóa (06-cam-copy.pdf)", t1.includes("06-cam-copy.pdf") && t1.includes("mã hóa"));
  // PDF có mật khẩu người dùng
  await emitDrop([`${FIX}/05-co-mat-khau.pdf`]);
  await cdp.waitFor(`document.body.innerText.includes('bảo vệ bằng mật khẩu')`, 10000, "chặn PDF mật khẩu");
  const still4 = (await bodyText()).includes("Xuất PDF (4 trang)");
  check("TN2: chặn PDF có mật khẩu, không thêm trang rác", still4);
  await cdp.shot("e2e-2b-blocked.png");
} catch (e) {
  check("TN2: luồng chỉnh trang PDF E2E", false, String(e));
}

/* ============================ TÍNH NĂNG 3: REDACTION ============================ */
try {
  await clickTab(3);
  await emitDrop([`${FIX}/01-hop-dong-3-trang.pdf`]);
  await cdp.waitFor(`!!document.querySelector('[title="Kéo chuột để vẽ khung che"]')`, 15000, "viewer redaction");
  await sleep(800);
  const exportDisabled0 = await cdp.eval(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Xuất PDF đã che')); return b ? b.disabled : null; })()`);
  check("TN3: chưa có khung che thì nút Xuất bị khóa", exportDisabled0 === true);
  await cdp.shot("e2e-3a-viewer.png");

  const rect = await cdp.eval(`document.querySelector('[title="Kéo chuột để vẽ khung che"]').getBoundingClientRect().toJSON()`);
  const drag = async (x0, y0, x1, y1) => {
    const px = (fx) => Math.round(rect.left + rect.width * fx);
    const py = (fy) => Math.round(rect.top + rect.height * fy);
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: px(x0), y: py(y0), button: "left", buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 6; i += 1) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: px(x0 + ((x1 - x0) * i) / 6), y: py(y0 + ((y1 - y0) * i) / 6), button: "left", buttons: 1 });
      await sleep(25);
    }
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: px(x1), y: py(y1), button: "left", buttons: 0, clickCount: 1 });
    await sleep(250);
  };
  await drag(0.14, 0.25, 0.62, 0.31); // che dòng "Số CCCD"
  await drag(0.14, 0.34, 0.72, 0.40); // che dòng "Số tài khoản"
  let text = await bodyText();
  check("TN3: kéo chuột vẽ được 2 khung che", text.includes("2 khung che"));
  await cdp.shot("e2e-3b-boxes.png");

  // Bấm vào khung đầu để xóa
  await cdp.eval(`document.querySelector('[title="Bấm để xóa khung che"]').click()`);
  await sleep(250);
  text = await bodyText();
  check("TN3: bấm vào khung để xóa (còn 1 khung)", text.includes("1 khung che"));
  const exportEnabled = await cdp.eval(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Xuất PDF đã che')); return b && !b.disabled; })()`);
  check("TN3: có khung che thì nút Xuất bật", exportEnabled === true);

  // Chuyển trang 2 rồi quay lại trang 1: khung che vẫn giữ
  await cdp.eval(`document.querySelector('button[title="Trang sau"]').click()`);
  await sleep(900);
  await cdp.eval(`document.querySelector('button[title="Trang trước"]').click()`);
  await sleep(900);
  text = await bodyText();
  check("TN3: khung che được lưu theo từng trang", text.includes("Trang 1 / 3") && text.includes("1 khung che"));
  await cdp.shot("e2e-3c-after.png");
} catch (e) {
  check("TN3: luồng redaction E2E", false, String(e));
}

/* ============================ TÍNH NĂNG 5: SỬA CHỮ PDF ============================ */
try {
  await clickTab(2);
  await emitDrop([`${FIX}/01-hop-dong-3-trang.pdf`]);
  await cdp.waitFor(
    `!!document.querySelector('[data-layer="chunk-edit"]') && /\\d+ đoạn chữ/.test(document.querySelector('main > div:not(.hidden)').innerText)`,
    15000,
    "lớp chữ trên trang",
  );
  const chunkCount = await cdp.eval(
    `Number((document.querySelector('main > div:not(.hidden)').innerText.match(/(\\d+) đoạn chữ/) || [])[1] || 0)`,
  );
  check("Sửa chữ: pdf.js nhận diện được các đoạn chữ trên trang", chunkCount >= 8, `chunks=${chunkCount}`);
  await cdp.shot("e2e-5a-edit-viewer.png");

  const wm5 = await cdp.eval(`(() => { const root = document.querySelector('main > div:not(.hidden)'); const cb = root.querySelector('[data-watermark-panel="wm-edit"] [data-wm-enabled]'); return { present: !!cb, checked: cb ? cb.checked : null }; })()`);
  check("Sửa chữ: có bật/tắt watermark khi xuất PDF, mặc định TẮT", wm5.present && wm5.checked === false, JSON.stringify(wm5));

  // Rê chuột lên dòng "Số CCCD" (dòng 6 của fixture: baseline y=660pt, chữ bắt đầu x=56pt) rồi bấm vào đó
  const layer = await cdp.eval(`document.querySelector('[data-layer="chunk-edit"]').getBoundingClientRect().toJSON()`);
  const pageHpt = 841.89;
  const clickX = Math.round(layer.left + layer.width * 0.2);
  const clickY = Math.round(layer.top + layer.height * ((pageHpt - 663.5) / pageHpt));
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: clickX, y: clickY });
  await sleep(300);
  const hoverInfo = await cdp.eval(
    `(() => { const h = document.querySelector('[data-chunk-highlight="hover"]'); return h ? h.getBoundingClientRect().toJSON() : null; })()`,
  );
  check(
    "Sửa chữ: rê chuột lên dòng 'Số CCCD' -> sáng khung gợi ý đúng dòng",
    !!hoverInfo && Math.abs(hoverInfo.top + hoverInfo.height / 2 - clickY) < 16,
    hoverInfo ? `cao=${Math.round(hoverInfo.height)}px` : "không có khung hover",
  );
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: clickX, y: clickY, button: "left", buttons: 1, clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: clickX, y: clickY, button: "left", buttons: 0, clickCount: 1 });
  await sleep(350);

  // Ô "Chữ mới" giờ là vùng soạn thảo WYSIWYG (contenteditable): đọc chữ + phông + cỡ + đậm/nghiêng của run đầu tiên
  const found = await cdp.eval(`(() => {
    const root = document.querySelector('main > div:not(.hidden)');
    const ed = root.querySelector('#edit-content');
    const first = ed ? ed.querySelector('span') : null;
    return {
      val: ed ? ed.textContent ?? '' : '',
      font: root.querySelector('#edit-font')?.value ?? '',
      bold: first ? (String(first.style.fontWeight) === '700' || first.style.fontWeight === 'bold') : false,
      italic: first ? first.style.fontStyle === 'italic' : false,
      size: root.querySelector('#edit-size')?.value ?? '',
    };
  })()`);
  check(
    "Sửa chữ: bấm đúng dòng 'Số CCCD' mở đúng biểu mẫu sửa (không nhảy sang dòng khác)",
    found.val.includes("Số CCCD") && found.val.includes("001099012345"),
    found.val ? found.val.slice(0, 50) : "form trống",
  );
  check(
    "Sửa chữ: tự nhận đúng phông gốc của dòng (Be Vietnam Pro, 11pt, không đậm, không nghiêng)",
    found.font === "bevietnam" && found.bold === false && found.italic === false && found.size === "11",
    `font=${found.font} bold=${found.bold} italic=${found.italic} size=${found.size}`,
  );
  const selBox = await cdp.eval(
    `(() => { const h = document.querySelector('[data-chunk-highlight="selected"]'); return h ? h.getBoundingClientRect().toJSON() : null; })()`,
  );
  check(
    "Sửa chữ: khung 'đang chọn' nằm đúng dòng vừa bấm",
    !!selBox && Math.abs(selBox.top + selBox.height / 2 - clickY) < 16,
    selBox ? `top=${Math.round(selBox.top)}` : "không có khung chọn",
  );
  const autofitGone = await cdp.eval(`document.querySelector('main > div:not(.hidden) #edit-autofit') === null`);
  check("Sửa chữ: đã bỏ ô 'Tự thu cỡ chữ' khỏi biểu mẫu", autofitGone === true);

  /* ---------- Tiện ích thao tác ô soạn thảo WYSIWYG (giống người dùng bôi đen + bấm nút) ---------- */
  const setEditorHtml = (html) =>
    cdp.eval(`(() => {
      const ed = document.querySelector('main > div:not(.hidden) #edit-content');
      if (!ed) return false;
      ed.innerHTML = ${JSON.stringify(html)};
      ed.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
  const selectInEditor = (needle) =>
    cdp.eval(`(() => {
      const ed = document.querySelector('main > div:not(.hidden) #edit-content');
      if (!ed) return false;
      const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const i = (node.textContent ?? '').indexOf(${JSON.stringify(needle)});
        if (i >= 0) {
          const r = document.createRange();
          r.setStart(node, i);
          r.setEnd(node, i + ${JSON.stringify(needle)}.length);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
          return true;
        }
      }
      return false;
    })()`);
  const clearEditorSelection = () =>
    cdp.eval(`(() => { const sel = window.getSelection(); if (sel) sel.removeAllRanges(); return true; })()`);
  const clickActive = (text, exact = true) =>
    cdp.eval(`(() => {
      const b = [...document.querySelector('main > div:not(.hidden)').querySelectorAll('button')].find((x) => ${exact ? `x.textContent.trim() === ${JSON.stringify(text)}` : `x.textContent.includes(${JSON.stringify(text)})`});
      if (!b) return false;
      b.click();
      return true;
    })()`);

  if (found.val) {
    // 1) Thay nội dung rồi Áp dụng
    await setEditorHtml("Số CCCD: 001099999999");
    await sleep(150);
    await clickActive("Áp dụng");
    await sleep(350);
    const afterReplace = await bodyText();
    const overlayHasNew = await cdp.eval(
      `[...document.querySelectorAll('main > div:not(.hidden) svg text')].some((t) => t.textContent.includes('001099999999'))`,
    );
    check("Sửa chữ: áp dụng thay thế -> overlay hiện chữ mới + badge '1 thay đổi'", afterReplace.includes("1 thay đổi") && overlayHasNew);
    await cdp.shot("e2e-5b-replaced.png");

    // 2) Chữ dài hơn vẫn giữ đúng cỡ gốc 11pt (không tự thu nhỏ) + khung chọn bao trọn chữ mới
    await setEditorHtml("Số CCCD: 001099999999 (bản mới)");
    await sleep(200);
    await clickActive("Cập nhật");
    await sleep(700);
    const keepSize = await cdp.eval(`Number(document.querySelector('main > div:not(.hidden) #edit-size')?.value ?? 0)`);
    const keepOverlayFont = await cdp.eval(
      `Number([...document.querySelectorAll('main > div:not(.hidden) svg text')].pop()?.getAttribute('font-size') ?? 0)`,
    );
    check(
      "Sửa chữ: chữ mới dài hơn vẫn giữ đúng cỡ gốc 11pt (không tự thu nhỏ)",
      keepSize === 11 && keepOverlayFont > 9.5 && keepOverlayFont < 10.5,
      `size=${keepSize} overlayFontPx=${keepOverlayFont.toFixed(1)}`,
    );
    const frameInfo = await cdp.eval(`(() => {
      const root = document.querySelector('main > div:not(.hidden)');
      const frame = root.querySelector('[data-edit-frame="selected"]');
      const t = [...root.querySelectorAll('svg text')].pop();
      const cover = root.querySelector('svg rect[stroke-dasharray="4 3"]');
      if (!frame || !t) return null;
      const f = frame.getBBox(); const b = t.getBBox(); const c = cover ? cover.getBBox() : null;
      return { fw: +f.width.toFixed(1), bw: +b.width.toFixed(1), cw: c ? +c.width.toFixed(1) : null, contains: f.x <= b.x + 0.6 && f.x + f.width >= b.x + b.width - 0.6 && f.y <= b.y + 0.6 && f.y + f.height >= b.y + b.height - 0.6 };
    })()`);
    check(
      "Sửa chữ: khung chọn bao trọn cả chữ mới tràn ra ngoài ô che cũ",
      !!frameInfo && frameInfo.contains && frameInfo.fw > frameInfo.bw && (frameInfo.cw == null || frameInfo.fw > frameInfo.cw),
      JSON.stringify(frameInfo),
    );
    await cdp.shot("e2e-5i-selection-frame.png");

    // 3) Chỉnh cỡ chữ tay 12pt rồi Cập nhật -> giữ đúng 12pt (không bị thu về 4pt)
    await cdp.eval(`(() => {
      const root = document.querySelector('main > div:not(.hidden)');
      const inp = root.querySelector('#edit-size');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(inp, '12');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(200);
    await clickActive("Cập nhật");
    await sleep(700);
    const lockedSize = await cdp.eval(`Number(document.querySelector('main > div:not(.hidden) #edit-size')?.value ?? 0)`);
    const lockedOverlayFont = await cdp.eval(
      `Number([...document.querySelectorAll('main > div:not(.hidden) svg text')].pop()?.getAttribute('font-size') ?? 0)`,
    );
    check(
      "Sửa chữ: chỉnh cỡ chữ tay (12pt) rồi Cập nhật -> giữ đúng 12pt (không bị thu về 4pt)",
      lockedSize === 12 && lockedOverlayFont > 10,
      `size=${lockedSize} overlayFontPx=${lockedOverlayFont.toFixed(1)}`,
    );

    // 5) WYSIWYG KIỂU WORD — ĐÚNG VÍ DỤ CỦA BỒ: "chào bạn", bôi đen "chào", bấm nút B trên thanh công cụ -> "chào" đậm, "bạn" thường
    await setEditorHtml("chào bạn");
    await sleep(200);
    await clearEditorSelection();
    const selOk = await selectInEditor("chào");
    await sleep(120);
    await cdp.eval(`document.querySelector('main > div:not(.hidden) [data-action="fmt-bold"]')?.click()`);
    await sleep(300);
    const afterBold = await cdp.eval(`(() => {
      const ed = document.querySelector('main > div:not(.hidden) #edit-content');
      const els = [...ed.querySelectorAll('span,b,strong')];
      const el = els.find((x) => (x.textContent ?? '') === 'chào');
      return { found: !!el, weight: el ? getComputedStyle(el).fontWeight : null, html: ed.innerHTML.slice(0, 160) };
    })()`);
    check(
      "Sửa chữ (kiểu Word): bôi đen 'chào' trong 'chào bạn' + bấm nút B -> chỉ 'chào' thành đậm",
      selOk === true && afterBold.found && (afterBold.weight === "700" || afterBold.weight === "bold"),
      JSON.stringify(afterBold),
    );
    await clickActive("Cập nhật");
    await sleep(600);
    const mixed = await cdp.eval(`(() => {
      const root = document.querySelector('main > div:not(.hidden)');
      const t = [...root.querySelectorAll('svg text')].find((el) => el.textContent.includes('chào'));
      if (!t) return null;
      const ts = [...t.querySelectorAll('tspan')];
      return { text: t.textContent, runs: ts.map((x) => ({ t: x.textContent, w: x.getAttribute('font-weight'), fs: x.getAttribute('font-style') })) };
    })()`);
    check(
      "Sửa chữ: trên trang 'chào' đậm (700) + 'bạn' thường (400) trong cùng 1 dòng — đúng ví dụ của bồ",
      !!mixed && mixed.text === "chào bạn" && mixed.runs.some((r) => r.t === "chào" && r.w === "700") && mixed.runs.some((r) => r.t === " bạn" && r.w === "400"),
      JSON.stringify(mixed),
    );
    await cdp.shot("e2e-5j-word-bold.png");

    // 6) Bôi đen "bạn" + bấm nút I -> "bạn" in nghiêng (chữ "chào" vẫn đậm)
    await clearEditorSelection();
    await selectInEditor("bạn");
    await sleep(120);
    await cdp.eval(`document.querySelector('main > div:not(.hidden) [data-action="fmt-italic"]')?.click()`);
    await sleep(300);
    const afterItalic = await cdp.eval(`(() => {
      const ed = document.querySelector('main > div:not(.hidden) #edit-content');
      const el = [...ed.querySelectorAll('span,i,em')].find((x) => (x.textContent ?? '') === 'bạn');
      return { found: !!el, style: el ? getComputedStyle(el).fontStyle : null };
    })()`);
    await clickActive("Cập nhật");
    await sleep(600);
    const mixed2 = await cdp.eval(`(() => {
      const root = document.querySelector('main > div:not(.hidden)');
      const t = [...root.querySelectorAll('svg text')].find((el) => el.textContent.includes('chào'));
      if (!t) return null;
      return { runs: [...t.querySelectorAll('tspan')].map((x) => ({ t: x.textContent, w: x.getAttribute('font-weight'), fs: x.getAttribute('font-style') })) };
    })()`);
    check(
      "Sửa chữ (kiểu Word): bôi đen 'bạn' + bấm nút I -> 'bạn' in nghiêng, 'chào' vẫn đậm",
      afterItalic.found &&
        afterItalic.style === "italic" &&
        !!mixed2 &&
        mixed2.runs.some((r) => r.t === "bạn" && r.fs === "italic" && r.w === "400") &&
        mixed2.runs.some((r) => r.t === "chào" && r.w === "700"),
      `editor=${JSON.stringify(afterItalic)} overlay=${JSON.stringify(mixed2?.runs)}`,
    );

    // 7) Bôi đen "chào" + chọn cỡ chữ 18pt ở thanh công cụ -> chỉ "chào" to hơn
    await clearEditorSelection();
    await selectInEditor("chào");
    await sleep(120);
    await cdp.eval(`(() => {
      const s = document.querySelector('main > div:not(.hidden) [data-action="run-size"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(s, '18');
      s.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await sleep(350);
    await clickActive("Cập nhật");
    await sleep(600);
    const sized = await cdp.eval(`(() => {
      const root = document.querySelector('main > div:not(.hidden)');
      const t = [...root.querySelectorAll('svg text')].find((el) => el.textContent.includes('chào'));
      if (!t) return null;
      return [...t.querySelectorAll('tspan')].map((x) => ({ t: x.textContent, fs: Number(x.getAttribute('font-size')) }));
    })()`);
    const chaoRun = sized?.find((r) => r.t === "chào");
    const banRun = sized?.find((r) => r.t === "bạn");
    check(
      "Sửa chữ (kiểu Word): bôi đen 'chào' + chọn cỡ 18pt -> 'chào' to gấp 1.5 lần 'bạn' (12pt)",
      !!chaoRun && !!banRun && Math.abs(chaoRun.fs / banRun.fs - 1.5) < 0.08,
      `chào=${chaoRun?.fs} bạn=${banRun?.fs}`,
    );
    await cdp.shot("e2e-5k-word-italic-size.png");

    // 8) Không bôi đen gì + bấm B -> áp cho CẢ ĐOẠN (tất cả đậm), bấm lần nữa -> cả đoạn thường
    await clearEditorSelection();
    await cdp.eval(`document.querySelector('main > div:not(.hidden) [data-action="fmt-bold"]')?.click()`);
    await sleep(300);
    await clickActive("Cập nhật");
    await sleep(600);
    const allBold1 = await cdp.eval(`(() => {
      const root = document.querySelector('main > div:not(.hidden)');
      const t = [...root.querySelectorAll('svg text')].find((el) => el.textContent.includes('chào'));
      return t ? [...t.querySelectorAll('tspan')].map((x) => x.getAttribute('font-weight')) : null;
    })()`);
    await clearEditorSelection();
    await cdp.eval(`document.querySelector('main > div:not(.hidden) [data-action="fmt-bold"]')?.click()`);
    await sleep(300);
    await clickActive("Cập nhật");
    await sleep(600);
    const allBold2 = await cdp.eval(`(() => {
      const root = document.querySelector('main > div:not(.hidden)');
      const t = [...root.querySelectorAll('svg text')].find((el) => el.textContent.includes('chào'));
      return t ? [...t.querySelectorAll('tspan')].map((x) => x.getAttribute('font-weight')) : null;
    })()`);
    check(
      "Sửa chữ (kiểu Word): không bôi đen gì + bấm B -> CẢ ĐOẠN đậm 700; bấm lần nữa -> CẢ ĐOẠN thường 400",
      !!allBold1 && allBold1.length >= 1 && allBold1.every((w) => w === "700") && !!allBold2 && allBold2.length >= 1 && allBold2.every((w) => w === "400"),
      `lần1=${JSON.stringify(allBold1)} lần2=${JSON.stringify(allBold2)}`,
    );
  }

  // Thêm chữ mới vào vị trí bất kỳ
  await clickActive("Thêm chữ");
  await sleep(250);
  const addRect = await cdp.eval(`document.querySelector('main > div:not(.hidden) [data-layer="chunk-add"]').getBoundingClientRect().toJSON()`);
  const ax = Math.round(addRect.left + addRect.width * 0.2);
  const ay = Math.round(addRect.top + addRect.height * 0.5);
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: ax, y: ay, button: "left", buttons: 1, clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: ax, y: ay, button: "left", buttons: 0, clickCount: 1 });
  await sleep(350);
  const afterAdd = await bodyText();
  check("Sửa chữ: chế độ 'Thêm chữ' -> bấm vào trang tạo chữ mới", afterAdd.includes("Chữ thêm mới") && afterAdd.includes("2 thay đổi"));
  await setEditorHtml("Ghi chú: đã kiểm tra");
  await sleep(150);
  await clickActive("Cập nhật");
  await sleep(300);
  const overlayHasNote = await cdp.eval(
    `[...document.querySelectorAll('main > div:not(.hidden) svg text')].some((t) => t.textContent.includes('Ghi chú: đã kiểm tra'))`,
  );
  check("Sửa chữ: cập nhật nội dung chữ thêm mới hiển thị trên overlay", overlayHasNote);
  await cdp.shot("e2e-5c-added.png");

  // Xóa thay đổi đang chọn (chữ thêm mới) -> còn 1 thay đổi
  await clickActive("Xóa thay đổi này", false);
  await sleep(300);
  const afterRemove = await bodyText();
  check("Sửa chữ: 'Xóa thay đổi này' hoạt động (còn 1 thay đổi)", afterRemove.includes("1 thay đổi") && !afterRemove.includes("2 thay đổi"));

  // Mở file có trang xoay sẵn -> báo không hỗ trợ sửa trực tiếp
  await emitDrop([`${FIX}/02-xoay-90.pdf`]);
  await cdp.waitFor(`document.body.innerText.includes('02-xoay-90.pdf') && document.body.innerText.includes('Trang 1 / 2')`, 12000, "mở file 02-xoay-90");
  await sleep(600);
  await cdp.eval(`[...document.querySelectorAll('main > div:not(.hidden) button')].find((b) => b.title === 'Trang sau')?.click()`);
  await cdp.waitFor(`document.querySelector('main > div:not(.hidden)').innerText.includes('xoay sẵn 90°')`, 8000, "cảnh báo trang xoay");
  check("Sửa chữ: trang xoay sẵn 90° được cảnh báo rõ, không cho sửa trực tiếp", true);
  await cdp.shot("e2e-5d-rotated-notice.png");

  // File 07: dòng bị pdf.js tách mảnh ("Kính g" font thường + "ửi:..." font đậm) và "n ă m" do pdf.js tự chèn dấu cách
  await emitDrop([`${FIX}/07-dong-bi-cat.pdf`]);
  await cdp.waitFor(
    `document.querySelector('main > div:not(.hidden)').innerText.includes('07-dong-bi-cat.pdf') && !!document.querySelector('[data-layer="chunk-edit"]') && /\\d+ đoạn chữ/.test(document.querySelector('main > div:not(.hidden)').innerText)`,
    12000,
    "mở file 07-dong-bi-cat",
  );
  await sleep(700);
  // Đưa khung xem về vị trí cuộn ban đầu (sau các bước thao tác trước, ô soạn thảo được focus có thể đã cuộn trang)
  await cdp.eval(`(() => {
    const layerEl = document.querySelector('main > div:not(.hidden) [data-layer="chunk-edit"]');
    const scroller = layerEl ? layerEl.closest('.thin-scroll') : null;
    if (scroller) scroller.scrollTop = 0;
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTop = 0;
  })()`);
  await sleep(300);
  const layer2 = await cdp.eval(`document.querySelector('[data-layer="chunk-edit"]').getBoundingClientRect().toJSON()`);
  const clickChunkAt = async (fx, fy) => {
    const x = Math.round(layer2.left + layer2.width * fx);
    const y = Math.round(layer2.top + layer2.height * fy);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await sleep(120);
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
    await sleep(320);
    return cdp.eval(`document.querySelector('main > div:not(.hidden) #edit-content')?.textContent ?? ''`);
  };
  // Dòng 1 (baseline 760, font 14 -> tâm 764.5): bấm vào phần "ửi:" phía sau (x ≈ 114pt)
  const line1 = await clickChunkAt(114 / 595.28, (841.89 - 764.5) / 841.89);
  check(
    "Sửa chữ: 'Kính g' + 'ửi: …' (2 mảnh khác font) được gộp liền — bấm phần sau chọn cả dòng",
    line1 === "Kính gửi: ông Nguyễn Văn An",
    line1 || "form trống",
  );
  // Dòng 2 (baseline 720, font 14 -> tâm 724.5): bấm vào chữ "ă" của "n ă m" (x ≈ 72pt)
  const line2 = await clickChunkAt(72 / 595.28, (841.89 - 724.5) / 841.89);
  check(
    "Sửa chữ: 'n ă m' do pdf.js chèn dấu cách được sửa thành 'năm' (không còn 'n ă m')",
    line2 === "năm 2026 là năm kiểm thử",
    line2 || "form trống",
  );
  await cdp.shot("e2e-5e-merged-line.png");

  // File 08: font có chân (Times-like: Tinos) thường + đậm -> tự nhận phông "serif" và đúng độ đậm/nghiêng
  await emitDrop([`${FIX}/08-font-co-chan.pdf`]);
  await cdp.waitFor(
    `document.querySelector('main > div:not(.hidden)').innerText.includes('08-font-co-chan.pdf') && !!document.querySelector('[data-layer="chunk-edit"]') && /\\d+ đoạn chữ/.test(document.querySelector('main > div:not(.hidden)').innerText)`,
    12000,
    "mở file 08-font-co-chan",
  );
  await sleep(700);
  const layer3 = await cdp.eval(`document.querySelector('[data-layer="chunk-edit"]').getBoundingClientRect().toJSON()`);
  const clickAt3 = async (xPt, baselinePt, fontPt) => {
    const x = Math.round(layer3.left + layer3.width * (xPt / 595.28));
    const y = Math.round(layer3.top + layer3.height * ((841.89 - (baselinePt + fontPt * 0.32)) / 841.89));
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await sleep(120);
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
    await sleep(350);
    return cdp.eval(
      `(() => { const root = document.querySelector('main > div:not(.hidden)'); const ed = root.querySelector('#edit-content'); const first = ed ? ed.querySelector('span') : null; return { val: ed?.textContent ?? '', font: root.querySelector('#edit-font')?.value ?? '', bold: first ? (String(first.style.fontWeight) === '700' || first.style.fontWeight === 'bold') : false, italic: first ? first.style.fontStyle === 'italic' : false, size: root.querySelector('#edit-size')?.value ?? '' }; })()`,
    );
  };
  const f1 = await clickAt3(150, 760, 12);
  check(
    "Sửa chữ: tự nhận phông 'Có chân' (Times-like) cho dòng Times thường 12pt",
    f1.font === "serif" && f1.bold === false && f1.italic === false && f1.val.startsWith("Điều khoản thanh toán") && f1.size === "12",
    `font=${f1.font} bold=${f1.bold} italic=${f1.italic} size=${f1.size}`,
  );
  const f2 = await clickAt3(120, 730, 14);
  check(
    "Sửa chữ: tự nhận đúng dòng in đậm (Times Bold 14pt)",
    f2.font === "serif" && f2.bold === true && f2.val.startsWith("TỔNG CỘNG") && f2.size === "14",
    `font=${f2.font} bold=${f2.bold} size=${f2.size}`,
  );
  await cdp.shot("e2e-5f-font-detect.png");

  // Dòng gốc đang in đậm: không bôi đen gì + bấm nút B -> CẢ ĐOẠN bỏ đậm (nét thường), giữ cỡ 14pt, không tự thu
  await clearEditorSelection();
  await cdp.eval(`document.querySelector('main > div:not(.hidden) [data-action="fmt-bold"]')?.click()`);
  await sleep(300);
  const edAfterB = await cdp.eval(`(() => { const ed = document.querySelector('main > div:not(.hidden) #edit-content'); const spans = [...ed.querySelectorAll('span')]; return spans.map((s) => String(s.style.fontWeight)); })()`);
  await clickActive("Áp dụng");
  await sleep(600);
  const regularResult = await cdp.eval(`(() => {
    const root = document.querySelector('main > div:not(.hidden)');
    const t = [...root.querySelectorAll('svg text')].find((el) => el.textContent.includes('TỔNG CỘNG'));
    if (!t) return { weights: [], size: '' };
    return { weights: [...t.querySelectorAll('tspan')].map((x) => x.getAttribute('font-weight')), size: root.querySelector('#edit-size')?.value ?? '' };
  })()`);
  check(
    "Sửa chữ (kiểu Word): dòng gốc in đậm -> không bôi đen gì + bấm B: CẢ ĐOẠN thành nét thường (400), giữ cỡ 14pt",
    edAfterB.length > 0 && edAfterB.every((w) => w === "400") && regularResult.weights.length >= 1 && regularResult.weights.every((w) => w === "400") && regularResult.size === "14",
    `editor=${JSON.stringify(edAfterB)} overlay=${JSON.stringify(regularResult.weights)} size=${regularResult.size}`,
  );
  await cdp.shot("e2e-5g-bold-off.png");

  // Đặt lại chữ đậm cho cả câu dài hơn -> toàn bộ 1 kiểu đậm đồng nhất (không sót phần nhạt)
  await setEditorHtml('<div><span style="font-weight:700">TỔNG CỘNG: 1.000.000 VNĐ (đã sửa dài hơn)</span></div>');
  await sleep(200);
  await clickActive("Cập nhật");
  await sleep(500);
  const uniformBold = await cdp.eval(`(() => {
    const root = document.querySelector('main > div:not(.hidden)');
    const t = [...root.querySelectorAll('svg text')].find((el) => el.textContent.includes('đã sửa dài hơn'));
    if (!t) return null;
    const ts = [...t.querySelectorAll('tspan')];
    return { n: ts.length, weights: ts.map((x) => x.getAttribute('font-weight')), text: t.textContent };
  })()`);
  check(
    "Sửa chữ: cả đoạn đậm + chữ dài thêm -> TOÀN BỘ in đậm đồng nhất (không sót phần nhạt)",
    !!uniformBold && uniformBold.n >= 1 && uniformBold.weights.every((w) => w === "700") && uniformBold.text === "TỔNG CỘNG: 1.000.000 VNĐ (đã sửa dài hơn)",
    JSON.stringify(uniformBold),
  );
  await cdp.shot("e2e-5g0-uniform-bold.png");
} catch (e) {
  check("Sửa chữ: luồng E2E", false, String(e));
}

// Lỗi console
const errors = cdp.events
  .filter((ev) => ev.method === "Runtime.exceptionThrown" || (ev.method === "Log.entryAdded" && ev.params.entry.level === "error") || (ev.method === "Runtime.consoleAPICalled" && ev.params.type === "error"))
  .map((ev) => JSON.stringify(ev.params).slice(0, 500));
check("Không có lỗi console/exception trong toàn bộ luồng", errors.length === 0, errors.join(" | "));

writeFileSync(join(outDir, "e2e-report.json"), JSON.stringify({ results, errors }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} kiểm tra E2E đạt.`);
ws.close();
process.exit(failed > 0 ? 1 : 0);
