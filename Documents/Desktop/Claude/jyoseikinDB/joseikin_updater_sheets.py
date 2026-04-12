# -*- coding: utf-8 -*-
"""
助成金マスターDB - Google Sheets 週次自動更新スクリプト
毎週月曜に GitHub Actions から実行される
"""
import os
import json
import time
import datetime
import requests
import gspread
from google.oauth2.service_account import Credentials

# ===== 設定 =====
SPREADSHEET_ID = os.environ.get("SPREADSHEET_ID", "1ZpUAnUwJjNNZZqA32hh0imdo1RlI4wmi7mTx-C_VQAs")
SHEET_NAME = "助成金マスター"
LOG_FILE = os.path.join(os.path.dirname(__file__), "update_log.txt")
REQUEST_TIMEOUT = 15
REQUEST_DELAY = 1.5

# 列インデックス（1始まり）
COL_NO        = 1
COL_NAME      = 2
COL_CATEGORY  = 3
COL_START     = 4
COL_END       = 5
COL_STATUS    = 6   # 締切ステータス
COL_SIZE      = 7
COL_AREA      = 8
COL_ORG       = 9
COL_ORG_TYPE  = 10
COL_AMOUNT    = 11
COL_RATE      = 12
COL_NOTES     = 13
COL_URL       = 14
COL_URL_ST    = 15  # URLステータス
COL_CHECK_ST  = 16  # 内容確認ステータス
COL_LAST_CHK  = 17  # 最終確認日
COL_REG_DATE  = 18
COL_REMARKS   = 19

SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
]


def get_client():
    creds_json = os.environ.get("GOOGLE_CREDENTIALS")
    if not creds_json:
        raise RuntimeError("環境変数 GOOGLE_CREDENTIALS が設定されていません")
    creds_dict = json.loads(creds_json)
    creds = Credentials.from_service_account_info(creds_dict, scopes=SCOPES)
    return gspread.authorize(creds)


def check_url(url):
    if not url or str(url).strip() in ("", "-", "None"):
        return "無効", "URLなし"
    url = str(url).strip()
    try:
        resp = requests.head(url, timeout=REQUEST_TIMEOUT, allow_redirects=True,
                             headers={"User-Agent": "Mozilla/5.0"})
        if resp.status_code < 400:
            return "OK", f"HTTP {resp.status_code}"
        # HEAD が弾かれるサイト用に GET も試す
        resp2 = requests.get(url, timeout=REQUEST_TIMEOUT, allow_redirects=True,
                             headers={"User-Agent": "Mozilla/5.0"}, stream=True)
        if resp2.status_code < 400:
            return "OK", f"HTTP {resp2.status_code}(GET)"
        return "要確認", f"HTTP {resp2.status_code}"
    except requests.exceptions.SSLError:
        return "要確認", "SSL証明書エラー"
    except requests.exceptions.ConnectionError:
        return "要確認", "接続エラー"
    except requests.exceptions.Timeout:
        return "要確認", "タイムアウト"
    except Exception as e:
        return "要確認", str(e)[:60]


def calc_deadline_status(end_date_str):
    if not end_date_str or str(end_date_str).strip() in ("", "-", "None"):
        return "次回未定"
    try:
        end = datetime.date.fromisoformat(str(end_date_str).replace("/", "-"))
        today = datetime.date.today()
        delta = (end - today).days
        if delta < 0:
            return "募集終了"
        elif delta <= 30:
            return "締切間近（30日以内）"
        else:
            return "募集中"
    except Exception:
        return "次回未定"


def write_log(message):
    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{timestamp}] {message}"
    print(line)
    with open(LOG_FILE, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def run():
    write_log("=== 週次更新開始 ===")
    client = get_client()
    sh = client.open_by_key(SPREADSHEET_ID)
    ws = sh.worksheet(SHEET_NAME)

    all_values = ws.get_all_values()
    header = all_values[0]
    data_rows = all_values[1:]

    today_str = datetime.date.today().strftime("%Y/%m/%d")
    updates = []  # (row_index, col_index, value) 1始まり

    for i, row in enumerate(data_rows):
        row_num = i + 2  # シート上の行番号（1行目=ヘッダー）

        # 行が空なら終了
        if not any(row):
            break

        name = row[COL_NAME - 1] if len(row) >= COL_NAME else ""
        if not name:
            continue

        # 締切ステータス更新
        end_date = row[COL_END - 1] if len(row) >= COL_END else ""
        new_status = calc_deadline_status(end_date)
        updates.append((row_num, COL_STATUS, new_status))

        # URL チェック
        url = row[COL_URL - 1] if len(row) >= COL_URL else ""
        url_status, detail = check_url(url)
        updates.append((row_num, COL_URL_ST, url_status))
        updates.append((row_num, COL_LAST_CHK, today_str))

        write_log(f"  [{row_num}] {name[:20]} | 締切:{new_status} | URL:{url_status}({detail})")
        time.sleep(REQUEST_DELAY)

    # バッチ更新（API呼び出しを最小化）
    if updates:
        cell_list = []
        for row_num, col_num, value in updates:
            cell = gspread.Cell(row_num, col_num, value)
            cell_list.append(cell)
        ws.update_cells(cell_list, value_input_option="USER_ENTERED")
        write_log(f"更新完了: {len(updates)} セル")

    write_log("=== 週次更新完了 ===\n")


if __name__ == "__main__":
    run()
