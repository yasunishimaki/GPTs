/**
 * MarkdownExporter - 議事録・文字起こしのMDファイル出力、音声ダウンロード
 */
class MarkdownExporter {
  constructor() {}

  /**
   * 議事録をMDファイルとしてダウンロード
   * @param {string} markdownContent - Markdown形式の議事録テキスト
   * @param {string} [meetingTitle] - 会議名（ファイル名に使用）
   */
  exportMinutes(markdownContent, meetingTitle) {
    if (!markdownContent) {
      throw new Error('議事録の内容がありません。');
    }

    const fileName = this._generateFileName('議事録', meetingTitle, 'md');
    this._downloadFile(markdownContent, fileName, 'text/markdown;charset=utf-8');
  }

  /**
   * 文字起こし全文をMDファイルとしてダウンロード
   * @param {{ time: string, text: string }[]} entries - 文字起こしエントリー配列
   * @param {string} [meetingTitle] - 会議名
   */
  exportTranscription(entries, meetingTitle) {
    if (!entries || entries.length === 0) {
      throw new Error('文字起こしデータがありません。');
    }

    let content = `# 文字起こし`;

    if (meetingTitle) {
      content += `: ${meetingTitle}`;
    }

    content += `\n\n`;
    content += `> 作成日時: ${new Date().toLocaleString('ja-JP')}\n\n`;
    content += `---\n\n`;

    entries.forEach((entry) => {
      content += `**[${entry.time}]** ${entry.text}\n\n`;
    });

    const fileName = this._generateFileName('文字起こし', meetingTitle, 'md');
    this._downloadFile(content, fileName, 'text/markdown;charset=utf-8');
  }

  /**
   * 録音音声ファイルをダウンロード
   * @param {Blob} audioBlob - 録音した音声Blob
   * @param {string} [meetingTitle] - 会議名
   */
  exportAudio(audioBlob, meetingTitle) {
    if (!audioBlob) {
      throw new Error('音声データがありません。');
    }

    const ext = this._getAudioExtension(audioBlob.type);
    const fileName = this._generateFileName('録音', meetingTitle, ext);

    const url = URL.createObjectURL(audioBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    // メモリ解放を少し遅延
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // ---- Private ----

  /**
   * ファイル名を生成
   */
  _generateFileName(prefix, meetingTitle, extension) {
    const now = new Date();
    const dateStr = [
      now.getFullYear(),
      (now.getMonth() + 1).toString().padStart(2, '0'),
      now.getDate().toString().padStart(2, '0'),
    ].join('-');

    const timeStr = [
      now.getHours().toString().padStart(2, '0'),
      now.getMinutes().toString().padStart(2, '0'),
    ].join('');

    let name = `${prefix}_${dateStr}_${timeStr}`;

    if (meetingTitle && meetingTitle.trim()) {
      // ファイル名に使えない文字を置換
      const safeName = meetingTitle.trim().replace(/[\\/:*?"<>|]/g, '_');
      name += `_${safeName}`;
    }

    return `${name}.${extension}`;
  }

  /**
   * テキストファイルをダウンロード
   */
  _downloadFile(content, fileName, mimeType) {
    // BOM付きUTF-8でエクスポート（日本語対応）
    const bom = '\uFEFF';
    const blob = new Blob([bom + content], { type: mimeType });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  /**
   * MIMEタイプから拡張子を取得
   */
  _getAudioExtension(mimeType) {
    if (mimeType.includes('webm')) return 'webm';
    if (mimeType.includes('ogg')) return 'ogg';
    if (mimeType.includes('mp4')) return 'mp4';
    if (mimeType.includes('wav')) return 'wav';
    return 'webm';
  }
}
