/**
 * GeminiClient - Gemini API を使った議事録自動生成
 */
class GeminiClient {
  constructor() {
    this.apiKey = '';
    this.model = 'gemini-2.5-flash';
    this.apiBaseUrl = 'https://generativelanguage.googleapis.com/v1beta/models';
  }

  /**
   * APIキーを設定
   * @param {string} key
   */
  setApiKey(key) {
    this.apiKey = key.trim();
  }

  /**
   * APIキーが設定済みかチェック
   * @returns {boolean}
   */
  hasApiKey() {
    return this.apiKey.length > 0;
  }

  /**
   * APIキーをローカルストレージに保存
   */
  saveApiKey() {
    localStorage.setItem('gemini_api_key', this.apiKey);
  }

  /**
   * ローカルストレージからAPIキーを読み込み
   * @returns {boolean} キーが存在したか
   */
  loadApiKey() {
    const key = localStorage.getItem('gemini_api_key');
    if (key) {
      this.apiKey = key;
      return true;
    }
    return false;
  }

  /**
   * APIキーをローカルストレージから削除
   */
  clearApiKey() {
    this.apiKey = '';
    localStorage.removeItem('gemini_api_key');
  }

  /**
   * 文字起こしテキストから議事録を生成
   * @param {string} transcription - タイムスタンプ付き文字起こしテキスト
   * @param {object} meetingInfo - 会議情報
   * @param {string} meetingInfo.title - 会議名
   * @param {string} meetingInfo.date - 日付
   * @param {string} meetingInfo.participants - 参加者
   * @param {string} meetingInfo.duration - 録音時間
   * @returns {Promise<string>} Markdown形式の議事録
   */
  async generateMinutes(transcription, meetingInfo) {
    if (!this.hasApiKey()) {
      throw new Error('Gemini APIキーが設定されていません。設定画面からAPIキーを入力してください。');
    }

    if (!transcription || transcription.trim().length === 0) {
      throw new Error('文字起こしテキストがありません。録音を行ってから議事録を生成してください。');
    }

    const prompt = this._buildPrompt(transcription, meetingInfo);

    try {
      const response = await fetch(
        `${this.apiBaseUrl}/${this.model}:generateContent?key=${this.apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: prompt,
              }],
            }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 4096,
            },
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        if (response.status === 400) {
          throw new Error('APIキーが無効です。正しいGemini APIキーを設定してください。');
        }
        if (response.status === 429) {
          throw new Error('APIのレート制限に達しました。しばらく待ってから再試行してください。');
        }
        throw new Error(`API エラー (${response.status}): ${errorData.error?.message || '不明なエラー'}`);
      }

      const data = await response.json();

      if (!data.candidates || data.candidates.length === 0) {
        throw new Error('APIから有効な応答がありませんでした。');
      }

      const generatedText = data.candidates[0].content.parts[0].text;
      return generatedText;

    } catch (error) {
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        throw new Error('ネットワークエラー: インターネット接続を確認してください。');
      }
      throw error;
    }
  }

  // ---- Private ----

  _buildPrompt(transcription, meetingInfo) {
    const header = [
      `## 会議情報`,
      `- 会議名: ${meetingInfo.title || '未設定'}`,
      `- 日時: ${meetingInfo.date || new Date().toLocaleString('ja-JP')}`,
      `- 参加者: ${meetingInfo.participants || '未設定'}`,
      `- 録音時間: ${meetingInfo.duration || '不明'}`,
    ].join('\n');

    return `あなたは優秀な議事録作成アシスタントです。以下の会議の文字起こしテキストから、構造化されたMarkdown形式の議事録を作成してください。

${header}

## 文字起こしテキスト
${transcription}

## 出力要件
以下のMarkdown形式で議事録を出力してください：

\`\`\`
# 議事録: [会議名]

## 基本情報
- **日時**: YYYY-MM-DD HH:MM
- **参加者**: 参加者リスト
- **録音時間**: XX分

## 要約
会議全体の要約を3-5文で簡潔に記述

## 主要な議題
### 議題1: [タイトル]
議題の内容を簡潔に記述

### 議題2: [タイトル]
議題の内容を簡潔に記述

## 決定事項
- 決定事項1
- 決定事項2

## アクションアイテム
- [ ] アクション1（担当: ○○、期限: ○○）
- [ ] アクション2（担当: ○○、期限: ○○）

## 次回の予定
次回会議の日時や議題があれば記述

## 備考
その他の重要事項
\`\`\`

注意事項:
- 文字起こしの誤認識を考慮し、文脈から適切に解釈してください
- 決定事項とアクションアイテムが明確に区別されるようにしてください
- 担当者名が特定できない場合は「要確認」としてください
- Markdownのコードブロック(\`\`\`)で囲まないでください。直接Markdownテキストを出力してください`;
  }
}
