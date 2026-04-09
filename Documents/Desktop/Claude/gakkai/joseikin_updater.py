"""
助成金マスターDB 週次自動更新スクリプト
=========================================
機能:
  1. URLファクトチェック（各行の公式URLのHTTPステータス確認）
  2. 締切ステータスの自動更新
  3. ファクトチェックログへの記録
  4. レポート出力

使い方:
  python joseikin_updater.py                  # 通常実行
  python joseikin_updater.py --url-only       # URLチェックのみ
  python joseikin_updater.py --dry-run        # 変更せず結果だけ表示
"""

import argparse
import datetime
import sys
import time

import requests
from openpyxl import load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

# ===== 設定 =====
EXCEL_PATH = r"C:\Users\go832\Documents\Desktop\Claude\gakkai\joseikin_master_template.xlsx"
SHEET_MASTER = "助成金マスター"
SHEET_LOG    = "ファクトチェックログ"

# 列インデックス（1始まり）
COL = {
    "no":        1,
    "name":      2,
    "category":  3,
    "start":     4,
    "end":       5,
    "status":    6,
    "size":      7,
    "location":  8,
    "org":       9,
    "org_type": 10,
    "amount":   11,
    "rate":     12,
    "cond":     13,
    "url":      14,
    "url_st":   15,
    "chk_st":   16,
    "last_chk": 17,
    "reg":      18,
    "note":     19,
}

# スタイル
ROW_ALT_FILL = PatternFill("solid", start_color="EEF2F7", end_color="EEF2F7")
WHITE_FILL   = PatternFill("solid", start_color="FFFFFF", end_color="FFFFFF")
RED_FILL     = PatternFill("solid", start_color="FFC7CE", end_color="FFC7CE")
GREEN_FILL   = PatternFill("solid", start_color="C6EFCE", end_color="C6EFCE")
ORANGE_FILL  = PatternFill("solid", start_color="FFEB9C", end_color="FFEB9C")
GRAY_FILL    = PatternFill("solid", start_color="D9D9D9", end_color="D9D9D9")
thin = Side(style="thin", color="CCCCCC")
border = Border(left=thin, right=thin, top=thin, bottom=thin)

REQUEST_TIMEOUT = 15   # 秒
REQUEST_DELAY   = 1.5  # リクエスト間隔（秒）
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"


# ===== URL チェック =====

def check_url(url: str) -> tuple[str, str]:
    """
    URLの生死を確認する。
    Returns: (status_label, detail_message)
      status_label: "OK" | "要確認" | "無効"
    """
    if not url or not str(url).startswith("http"):
        return "要確認", "URLなし/不正フォーマット"

    try:
        resp = requests.get(
            str(url),
            timeout=REQUEST_TIMEOUT,
            headers={"User-Agent": USER_AGENT},
            allow_redirects=True,
        )
        code = resp.status_code
        if code == 200:
            return "OK", f"HTTP {code}"
        elif code in (301, 302, 307, 308):
            return "要確認", f"リダイレクト HTTP {code}"
        elif code == 404:
            return "無効", f"HTTP {code} Not Found"
        elif code in (403, 401):
            return "要確認", f"HTTP {code} アクセス制限（手動確認要）"
        else:
            return "要確認", f"HTTP {code}"
    except requests.exceptions.Timeout:
        return "要確認", "タイムアウト"
    except requests.exceptions.ConnectionError:
        return "無効", "接続エラー"
    except Exception as e:
        return "要確認", f"例外: {type(e).__name__}"


# ===== 締切ステータス計算 =====

def calc_deadline_status(end_date) -> str:
    """応募終了日から締切ステータスを返す。"""
    if not end_date:
        return "次回未定"

    today = datetime.date.today()

    # openpyxlはdatetime.datetimeで返すことがある
    if isinstance(end_date, datetime.datetime):
        end_date = end_date.date()
    elif isinstance(end_date, str):
        try:
            end_date = datetime.datetime.strptime(end_date, "%Y/%m/%d").date()
        except ValueError:
            return "次回未定"

    if end_date < today:
        return "募集終了"
    elif (end_date - today).days <= 30:
        return "締切間近（30日以内）"
    else:
        return "募集中"


def status_fill(status: str) -> PatternFill:
    mapping = {
        "募集中":             GREEN_FILL,
        "締切間近（30日以内）": ORANGE_FILL,
        "募集終了":           GRAY_FILL,
        "次回未定":           WHITE_FILL,
    }
    return mapping.get(status, WHITE_FILL)


def url_status_fill(url_st: str) -> PatternFill:
    if url_st in ("要確認", "無効"):
        return RED_FILL
    return WHITE_FILL


# ===== ログ書き込み =====

def append_log(ws_log, today_str: str, no, name: str, url: str,
               result: str, memo: str, checker: str = "自動"):
    next_row = ws_log.max_row + 1
    row_data = [today_str, no, name, url, result, memo, checker]
    fill = ROW_ALT_FILL if next_row % 2 == 1 else WHITE_FILL
    for col_idx, val in enumerate(row_data, 1):
        cell = ws_log.cell(row=next_row, column=col_idx, value=val)
        cell.font = Font(name="Arial", size=9)
        cell.border = border
        cell.alignment = Alignment(vertical="center", wrap_text=(col_idx in [3, 4, 6]))
        cell.fill = fill
    ws_log.row_dimensions[next_row].height = 22


# ===== メイン処理 =====

def run(url_only: bool = False, dry_run: bool = False):
    today = datetime.date.today()
    today_str = today.strftime("%Y/%m/%d")

    print(f"\n{'='*55}")
    print(f"  助成金マスターDB 週次更新 [{today_str}]")
    if dry_run:
        print("  ★ DRY RUN モード（ファイル変更なし）")
    print(f"{'='*55}\n")

    wb = load_workbook(EXCEL_PATH)
    ws_master = wb[SHEET_MASTER]
    ws_log    = wb[SHEET_LOG]

    stats = {"total": 0, "ok": 0, "warn": 0, "error": 0,
             "deadline_updated": 0, "url_updated": 0}

    for row in ws_master.iter_rows(min_row=2):
        no   = row[COL["no"] - 1].value
        if not no:
            continue

        stats["total"] += 1
        name    = row[COL["name"] - 1].value or ""
        url     = row[COL["url"] - 1].value or ""
        end_val = row[COL["end"] - 1].value
        old_url_st   = row[COL["url_st"] - 1].value or ""
        # 締切ステータス列は数式セルのため、計算値ではなく自分で計算する
        old_deadline = ""
        row_idx = row[0].row

        print(f"[{no:>2}] {str(name)[:35]:<35}", end=" ")

        # --- 締切ステータス更新（数式を計算値に置換）---
        if not url_only:
            new_deadline = calc_deadline_status(end_val)
            stats["deadline_updated"] += 1
            if not dry_run:
                cell = row[COL["status"] - 1]
                cell.value = new_deadline
                cell.fill = status_fill(new_deadline)

        # --- URL チェック ---
        time.sleep(REQUEST_DELAY)
        url_result, url_memo = check_url(url)

        if url_result == "OK":
            stats["ok"] += 1
            print(f"URL:[OK]", end="")
        elif url_result == "要確認":
            stats["warn"] += 1
            print(f"URL:[要確認] {url_memo}", end="")
        else:
            stats["error"] += 1
            print(f"URL:[無効] {url_memo}", end="")

        # URLステータス変化があれば更新 & ログ記録
        changed = url_result != old_url_st
        if changed:
            stats["url_updated"] += 1
            log_result = url_result if url_result != "OK" else "問題なし"
            log_memo = f"URLステータス変化: {old_url_st} → {url_result}。{url_memo}"

            if not dry_run:
                # マスターシート更新
                url_cell = row[COL["url_st"] - 1]
                url_cell.value = url_result
                url_cell.fill = url_status_fill(url_result)

                chk_cell = row[COL["chk_st"] - 1]
                if url_result == "OK":
                    pass  # 内容確認ステータスはそのまま
                else:
                    chk_cell.value = "差異あり"

                row[COL["last_chk"] - 1].value = today_str

                # ログ追記
                append_log(ws_log, today_str, no, str(name), str(url),
                           log_result, log_memo)
        else:
            # 変化なしでも最終確認日を更新
            if not dry_run:
                row[COL["last_chk"] - 1].value = today_str

        print()  # 改行

    # 変化なしURL は定期ログに一括記録
    if not dry_run:
        append_log(ws_log, today_str, "-", "【週次バッチ完了】",
                   "-", "問題なし",
                   f"全{stats['total']}件チェック完了。"
                   f"URL変化:{stats['url_updated']}件 / "
                   f"締切変化:{stats['deadline_updated']}件")

    # ===== サマリー =====
    print(f"\n{'='*55}")
    print(f"  完了サマリー")
    print(f"{'='*55}")
    print(f"  対象件数          : {stats['total']} 件")
    print(f"  URL正常 (OK)      : {stats['ok']} 件")
    print(f"  URL要確認         : {stats['warn']} 件")
    print(f"  URL無効           : {stats['error']} 件")
    print(f"  URLステータス変化 : {stats['url_updated']} 件")
    print(f"  締切ステータス変化: {stats['deadline_updated']} 件")

    if not dry_run:
        wb.save(EXCEL_PATH)
        print(f"\n  ✓ 保存完了: {EXCEL_PATH}")
    else:
        print(f"\n  ★ DRY RUN のためファイルは変更されていません")

    print()

    # 問題があれば警告
    if stats["error"] > 0 or stats["warn"] > 0:
        print(f"  [!] 要対応: URLエラー{stats['error']}件 / 要確認{stats['warn']}件")
        print(f"     -> Excelの「ファクトチェックログ」シートを確認してください\n")

    return stats


# ===== エントリポイント =====

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="助成金マスターDB 週次更新ツール")
    parser.add_argument("--url-only",  action="store_true", help="URLチェックのみ実行")
    parser.add_argument("--dry-run",   action="store_true", help="変更せずに結果表示のみ")
    args = parser.parse_args()

    try:
        stats = run(url_only=args.url_only, dry_run=args.dry_run)
        # URLエラーがある場合は終了コード1
        sys.exit(1 if stats["error"] > 0 else 0)
    except PermissionError:
        print("\n[エラー] Excelファイルが開いています。閉じてから再実行してください。")
        sys.exit(2)
    except FileNotFoundError:
        print(f"\n[エラー] ファイルが見つかりません: {EXCEL_PATH}")
        sys.exit(2)
