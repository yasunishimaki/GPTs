/**
 * SpeechTranscriber - Web Speech API を使ったリアルタイム文字起こし
 * 自動再接続、タイムスタンプ管理、暫定/確定テキスト管理を提供
 */
class SpeechTranscriber {
  constructor() {
    this.recognition = null;
    this.isRunning = false;
    this.shouldRestart = false;
    this.language = 'ja-JP';

    // 文字起こし結果
    this.entries = []; // { time: string, text: string }

    // タイミング
    this.recordingStartTime = null;

    // コールバック
    this.onInterimResult = null;   // 暫定結果 (text)
    this.onFinalResult = null;     // 確定結果 ({ time, text })
    this.onError = null;           // エラー (error)
    this.onStatusChange = null;    // ステータス変更 (status)

    // 再接続制御
    this._restartTimeout = null;
    this._restartCount = 0;
    this._maxRestarts = 100;
  }

  /**
   * Web Speech API が利用可能かチェック
   */
  static isSupported() {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  /**
   * 認識言語を設定
   * @param {string} lang - 言語コード (例: 'ja-JP', 'en-US')
   */
  setLanguage(lang) {
    this.language = lang;
    // 実行中の場合は再起動
    if (this.isRunning) {
      this._restart();
    }
  }

  /**
   * 文字起こしを開始
   * @param {number} [recordingStartTime] - 録音開始時刻（Date.now()）
   */
  start(recordingStartTime) {
    if (!SpeechTranscriber.isSupported()) {
      if (this.onError) {
        this.onError(new Error('このブラウザはWeb Speech APIに対応していません。Chrome または Edge をお使いください。'));
      }
      return;
    }

    this.recordingStartTime = recordingStartTime || Date.now();
    this.shouldRestart = true;
    this._restartCount = 0;
    this._createRecognition();
    this._startRecognition();
  }

  /**
   * 文字起こしを停止
   */
  stop() {
    this.shouldRestart = false;
    this.isRunning = false;

    if (this._restartTimeout) {
      clearTimeout(this._restartTimeout);
      this._restartTimeout = null;
    }

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {
        // 既に停止している場合のエラーは無視
      }
    }

    this._emitStatus('stopped');
  }

  /**
   * 全ての文字起こし結果を取得
   * @returns {{ time: string, text: string }[]}
   */
  getEntries() {
    return [...this.entries];
  }

  /**
   * 全文テキストを取得
   * @returns {string}
   */
  getFullText() {
    return this.entries.map(e => e.text).join('\n');
  }

  /**
   * タイムスタンプ付き全文テキストを取得
   * @returns {string}
   */
  getTimestampedText() {
    return this.entries.map(e => `[${e.time}] ${e.text}`).join('\n');
  }

  /**
   * 結果をクリア
   */
  clear() {
    this.entries = [];
  }

  // ---- Private ----

  _createRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.recognition = new SpeechRecognition();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = this.language;
    this.recognition.maxAlternatives = 1;

    // 確定結果と暫定結果の処理
    this.recognition.onresult = (event) => {
      let interimText = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0].transcript.trim();

        if (result.isFinal) {
          if (transcript) {
            const entry = {
              time: this._getTimestamp(),
              text: transcript,
            };
            this.entries.push(entry);

            if (this.onFinalResult) {
              this.onFinalResult(entry);
            }
          }
        } else {
          interimText += transcript;
        }
      }

      if (this.onInterimResult) {
        this.onInterimResult(interimText);
      }
    };

    // エラーハンドリング
    this.recognition.onerror = (event) => {
      console.warn('Speech Recognition Error:', event.error);

      if (event.error === 'no-speech') {
        // 無音: 自動再接続
        return;
      }

      if (event.error === 'aborted') {
        // 中断: 再接続を試みる
        return;
      }

      if (event.error === 'not-allowed') {
        this.shouldRestart = false;
        if (this.onError) {
          this.onError(new Error('マイクのアクセスが拒否されました。ブラウザの設定からマイクを許可してください。'));
        }
        return;
      }

      if (this.onError) {
        this.onError(new Error(`音声認識エラー: ${event.error}`));
      }
    };

    // 終了時の自動再接続
    this.recognition.onend = () => {
      this.isRunning = false;

      if (this.shouldRestart && this._restartCount < this._maxRestarts) {
        this._restartCount++;
        this._restartTimeout = setTimeout(() => {
          this._startRecognition();
        }, 300);
      } else {
        this._emitStatus('stopped');
      }
    };

    this.recognition.onstart = () => {
      this.isRunning = true;
      this._emitStatus('listening');
    };
  }

  _startRecognition() {
    try {
      this.recognition.start();
    } catch (e) {
      // すでに開始している場合
      console.warn('Recognition already started:', e);
    }
  }

  _restart() {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {
        // 無視
      }
    }
    setTimeout(() => {
      this._createRecognition();
      this._startRecognition();
    }, 200);
  }

  _getTimestamp() {
    const elapsed = Date.now() - this.recordingStartTime;
    const totalSeconds = Math.floor(elapsed / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }

  _emitStatus(status) {
    if (this.onStatusChange) {
      this.onStatusChange(status);
    }
  }
}
