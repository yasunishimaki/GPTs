/**
 * 学会サイト画像収集スクリプト
 * URLリストを貼り付けるだけで画像保存まで一気に完結する
 */

// ==================== WebApp エントリポイント ====================

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('学会サイト画像収集')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * index.html から呼び出されるサーバーサイド関数
 * @param {string} gakkaiName  学会名（フォルダ名に使用）
 * @param {string} urlsText    改行区切りのURLリスト
 * @param {string} driveFolderUrl DriveフォルダURL（省略可）
 * @returns {{success: boolean, log: string}}
 */
function runFromWebApp(gakkaiName, urlsText, driveFolderUrl) {
  const logs = [];
  const log = msg => { logs.push(msg); console.log(msg); };

  try {
    if (!gakkaiName) throw new Error('学会名が指定されていません。');
    if (!urlsText)   throw new Error('URLリストが入力されていません。');

    const props = PropertiesService.getScriptProperties();
    const PAGESPEED_API_KEY = props.getProperty('PAGESPEED_API_KEY');
    if (!PAGESPEED_API_KEY) {
      throw new Error("スクリプトプロパティに 'PAGESPEED_API_KEY' が設定されていません。");
    }

    // 保存先フォルダIDの決定
    let rootFolderId;
    if (driveFolderUrl && driveFolderUrl.trim() !== '') {
      rootFolderId = extractFolderIdFromUrl(driveFolderUrl.trim());
      if (!rootFolderId) throw new Error('DriveフォルダURLからフォルダIDを取得できませんでした。URLを確認してください。');
      log(`📁 保存先: 入力URLのフォルダ (${rootFolderId})`);
    } else {
      rootFolderId = props.getProperty('FOLDER_ID');
      if (!rootFolderId) throw new Error("スクリプトプロパティに 'FOLDER_ID' が設定されていません。");
      log(`📁 保存先: デフォルトフォルダ (FOLDER_ID)`);
    }

    log(`=== 処理開始: ${gakkaiName} ===`);

    const targetSites = parseUrlList(gakkaiName, urlsText, log);
    if (targetSites.length === 0) throw new Error('有効なURLが1件も見つかりませんでした。');
    log(`🔗 ${targetSites.length} 件のURLを読み込みました。`);

    const rootFolder   = DriveApp.getFolderById(rootFolderId);
    const gakkaiFolder = getOrCreateFolder(rootFolder, gakkaiName);

    targetSites.forEach(site => {
      processSite(site, gakkaiFolder, PAGESPEED_API_KEY);
      Utilities.sleep(1500);
    });

    log(`=== 処理完了: ${gakkaiName} ===`);
    return { success: true, log: logs.join('\n') };

  } catch (e) {
    log(`❌ ${e.message}`);
    return { success: false, log: logs.join('\n') };
  }
}

/**
 * DriveフォルダURLからフォルダIDを抽出する
 * 対応形式:
 *   https://drive.google.com/drive/folders/{id}
 *   https://drive.google.com/drive/u/0/folders/{id}
 */
function extractFolderIdFromUrl(url) {
  const m = url.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  return m ? m[1] : null;
}

// ==================== GAS直接実行用エントリポイント ====================

function collectGakkaiDesigns() {
  let ui = null;
  try { ui = SpreadsheetApp.getUi(); } catch (e1) {
    try { ui = DocumentApp.getUi(); } catch (e2) { /* スタンドアロン */ }
  }

  // ① 学会名の入力
  let gakkaiName;
  if (ui) {
    const r = ui.prompt('学会名を入力', '収集したい学会名を入力してください（例：日本循環器学会）', ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) { console.log('キャンセルされました。'); return; }
    gakkaiName = r.getResponseText().trim();
  } else {
    const v = Browser.inputBox('学会名を入力', '収集したい学会名を入力してください（例：日本循環器学会）', Browser.Buttons.OK_CANCEL);
    if (!v || v === 'cancel') { console.log('キャンセルされました。'); return; }
    gakkaiName = v.trim();
  }
  if (!gakkaiName) { console.log('❌ 学会名が入力されていません。'); return; }

  // ② URLリストの入力（1行1件）
  let urlsText;
  if (ui) {
    const r = ui.prompt('URLリストを貼り付け', '収集するURLを1行1件で入力してください。', ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) { console.log('キャンセルされました。'); return; }
    urlsText = r.getResponseText().trim();
  } else {
    const v = Browser.inputBox('URLリストを貼り付け', '収集するURLを1行1件で入力してください。', Browser.Buttons.OK_CANCEL);
    if (!v || v === 'cancel') { console.log('キャンセルされました。'); return; }
    urlsText = v.trim();
  }
  if (!urlsText) { console.log('❌ URLが入力されていません。'); return; }

  // スクリプトプロパティ読み込み
  const props = PropertiesService.getScriptProperties();
  const PAGESPEED_API_KEY = props.getProperty('PAGESPEED_API_KEY');
  const ROOT_FOLDER_ID    = props.getProperty('FOLDER_ID');
  if (!PAGESPEED_API_KEY || !ROOT_FOLDER_ID) {
    console.log("❌ スクリプトプロパティに 'PAGESPEED_API_KEY' または 'FOLDER_ID' が設定されていません。");
    return;
  }

  console.log(`=== 処理開始: ${gakkaiName} ===`);

  const targetSites = parseUrlList(gakkaiName, urlsText);
  if (targetSites.length === 0) { console.log('❌ 有効なURLが1件もありませんでした。'); return; }
  console.log(`🔗 ${targetSites.length} 件のURLを読み込みました。`);

  const rootFolder   = DriveApp.getFolderById(ROOT_FOLDER_ID);
  const gakkaiFolder = getOrCreateFolder(rootFolder, gakkaiName);

  targetSites.forEach(site => {
    processSite(site, gakkaiFolder, PAGESPEED_API_KEY);
    Utilities.sleep(1500);
  });

  console.log(`=== すべての処理が終了しました（${gakkaiName}）===`);
}

// ==================== URLリスト解析 ====================

/**
 * 改行区切りのテキストを site オブジェクトの配列に変換する
 * @returns {Array<{year:string, nth:string, name:string, url:string}>}
 */
function parseUrlList(gakkaiName, urlsText, log) {
  if (!log) log = console.log;
  const sites = [];
  const seen  = new Set();

  urlsText.split(/\r?\n/).forEach(line => {
    const url = line.trim();
    if (!url || !url.startsWith('http')) return;
    if (url.toLowerCase().endsWith('.pdf')) return;
    if (seen.has(url)) return;

    const yearMatch = url.match(/20\d{2}/);
    const year = yearMatch ? yearMatch[0] : '不明';
    const nth  = extractNth(url, '');

    seen.add(url);
    sites.push({ year, nth, name: `${gakkaiName} ${year}${nth ? ' ' + nth : ''}`, url });
    log(`  📎 [${year}${nth ? '/' + nth : ''}] ${url}`);
  });

  sites.sort((a, b) => (b.year > a.year ? 1 : -1));
  return sites;
}

// ==================== サイト処理 ====================

/**
 * 1サイトに対して画像収集を行う
 * ① PageSpeed APIでキービジュアルのスクリーンショットを必ず保存する
 * ② 可能であればHTMLから部品画像ファイルを追加保存する
 */
function processSite(site, gakkaiFolder, pagespeedApiKey) {
  try {
    console.log(`\n📂 処理中: ${site.name} (${site.url})`);

    // ① スクリーンショットを必ず保存
    saveScreenshot(site, gakkaiFolder, pagespeedApiKey);

    // ② HTMLから部品画像を追加保存（取得できればプラスα）
    console.log(`  🔍 HTML部品画像を追加取得中...`);
    const savedCount = saveImagesFromHtml(site, gakkaiFolder);
    if (savedCount > 0) {
      console.log(`  ✅ 部品画像保存完了: ${savedCount} 件`);
    } else {
      console.log(`  ℹ️ 部品画像は取得できませんでした（動的サイト等）。`);
    }

  } catch (e) {
    console.log(`❌ Error: ${site.name} の処理中に予期せぬエラー。理由: ${e.message}`);
  }
}

// ==================== HTML画像収集 ====================

/**
 * HTMLを取得してimgタグ・CSS背景画像URLを抽出し、Driveに保存する
 * @returns {number} 保存できた画像の件数
 */
function saveImagesFromHtml(site, yearFolder) {
  let html;
  try {
    const res = UrlFetchApp.fetch(site.url, {
      muteHttpExceptions: true,
      followRedirects: true,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' }
    });
    if (res.getResponseCode() !== 200) {
      console.log(`  ⚠️ HTTP ${res.getResponseCode()}: HTMLの取得に失敗`);
      return 0;
    }
    html = res.getContentText();
  } catch (e) {
    console.log(`  ⚠️ HTML取得エラー: ${e.message}`);
    return 0;
  }

  const imageUrls = extractImageUrls(html, site.url);
  if (imageUrls.length === 0) {
    console.log('  ⚠️ HTMLから画像URLを抽出できませんでした。');
    return 0;
  }

  console.log(`  🖼️ 抽出された画像URL: ${imageUrls.length} 件`);
  let savedCount = 0;

  imageUrls.forEach((imgUrl, idx) => {
    if (savedCount >= 20) return; // 1サイトにつき最大20枚
    try {
      const imgRes = UrlFetchApp.fetch(imgUrl, {
        muteHttpExceptions: true,
        followRedirects: true
      });
      if (imgRes.getResponseCode() !== 200) return;

      const contentType = imgRes.getHeaders()['Content-Type'] || imgRes.getHeaders()['content-type'] || 'image/jpeg';
      if (!contentType.startsWith('image/')) return;

      const ext    = contentTypeToExt(contentType);
      const prefix = site.nth
        ? (site.year !== '不明' ? `${site.nth}_${site.year}` : site.nth)
        : site.year;
      const safeName = sanitizeFilename(`${prefix}_image${String(idx + 1).padStart(2, '0')}${ext}`);

      yearFolder.createFile(imgRes.getBlob().setName(safeName));
      savedCount++;
      console.log(`    💾 保存: ${safeName}`);
      Utilities.sleep(300);
    } catch (e) {
      // 個別画像の失敗は無視して続行
    }
  });

  return savedCount;
}

/**
 * HTMLからimg src・CSS background-image のURLを抽出する
 * @returns {string[]} 絶対URLの配列（重複なし）
 */
function extractImageUrls(html, baseUrl) {
  const seen = new Set();
  const urls = [];
  const base = getBaseUrl(baseUrl);

  // imgタグ src / data-src / data-lazy-src
  const imgPattern = /<img[^>]+(?:src|data-src|data-lazy-src)=["']([^"']+)["']/gi;
  let m;
  while ((m = imgPattern.exec(html)) !== null) {
    addImageUrl(m[1], base, seen, urls);
  }

  // CSS background-image: url(...)
  const bgPattern = /background(?:-image)?\s*:\s*url\(\s*["']?([^"')]+)["']?\s*\)/gi;
  while ((m = bgPattern.exec(html)) !== null) {
    addImageUrl(m[1], base, seen, urls);
  }

  // メインビジュアルらしい画像を優先
  const priority = /main|hero|kv|key[-_]?visual|visual|banner|top|mv|fv|first/i;
  urls.sort((a, b) => {
    const aP = priority.test(a) ? 0 : 1;
    const bP = priority.test(b) ? 0 : 1;
    return aP - bP;
  });

  return urls;
}

function addImageUrl(raw, base, seen, urls) {
  if (!raw || raw.startsWith('data:')) return;
  raw = raw.trim();
  try {
    let abs;
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      abs = raw;
    } else if (raw.startsWith('//')) {
      abs = 'https:' + raw;
    } else if (raw.startsWith('/')) {
      abs = base + raw;
    } else {
      abs = base + '/' + raw;
    }
    if (/\.(svg|gif|ico|woff|woff2|ttf|eot)(\?.*)?$/i.test(abs)) return;
    if (seen.has(abs)) return;
    seen.add(abs);
    urls.push(abs);
  } catch (e) {
    // 不正URLは無視
  }
}

function getBaseUrl(url) {
  const m = url.match(/^(https?:\/\/[^/]+)/);
  return m ? m[1] : '';
}

// ==================== PageSpeed フォールバック ====================

/**
 * PageSpeed APIのfinal-screenshotでスクリーンショットを保存する
 */
function saveScreenshot(site, yearFolder, pagespeedApiKey) {
  try {
    const apiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(site.url)}&screenshot=true&key=${pagespeedApiKey}`;
    const response = UrlFetchApp.fetch(apiUrl, { muteHttpExceptions: true });
    const resJson  = JSON.parse(response.getContentText());

    if (resJson.error) throw new Error(resJson.error.message);

    const screenshotData = resJson.lighthouseResult.audits['final-screenshot'].details.data;
    const prefix   = site.nth
      ? (site.year !== '不明' ? `${site.nth}_${site.year}` : site.nth)
      : site.year;
    const safeName = sanitizeFilename(`${prefix}_screenshot.png`);

    const blob = Utilities.newBlob(
      Utilities.base64Decode(screenshotData.split(',')[1]),
      'image/png',
      safeName
    );
    yearFolder.createFile(blob);
    console.log(`  ✅ スクショ保存: ${safeName}`);
  } catch (e) {
    console.log(`  ❌ PageSpeed失敗: ${site.name} / ${e.message}`);
  }
}

// ==================== ユーティリティ ====================

/**
 * URLまたはタイトルから回次（例: 113th, 第113回）を抽出して返す
 * @returns {string} 例: "113th" / "" (見つからない場合)
 */
function extractNth(url, title) {
  const text = url + ' ' + title;

  // 日本語: 第113回
  const jpMatch = text.match(/第(\d{1,4})回/);
  if (jpMatch) return jpMatch[1] + 'th';

  // English ordinal: 113th, 113rd, 112nd, 111st
  const enMatch = text.match(/\b(\d{1,4})(st|nd|rd|th)\b/i);
  if (enMatch) return enMatch[1] + enMatch[2].toLowerCase();

  return '';
}

/**
 * 親フォルダ内に指定名のフォルダを取得または作成する
 */
function getOrCreateFolder(parentFolder, folderName) {
  const name = sanitizeFilename(folderName);
  const it   = parentFolder.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parentFolder.createFolder(name);
}

/**
 * ファイル名に使えない文字を除去する
 */
function sanitizeFilename(name) {
  return name.replace(/[\\/:*?"<>|]/g, '_').trim();
}

/**
 * Content-Typeから拡張子を返す
 */
function contentTypeToExt(contentType) {
  const map = {
    'image/jpeg': '.jpg',
    'image/jpg':  '.jpg',
    'image/png':  '.png',
    'image/webp': '.webp',
    'image/gif':  '.gif',
    'image/bmp':  '.bmp',
    'image/tiff': '.tiff'
  };
  const base = (contentType.split(';')[0] || '').trim().toLowerCase();
  return map[base] || '.jpg';
}
