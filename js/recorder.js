/**
 * MeetingRecorder - 会議の音声を録音するモジュール
 * MediaRecorder API + Web Audio API（波形表示）を使用
 */
class MeetingRecorder {
  constructor() {
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.stream = null;
    this.audioContext = null;
    this.analyser = null;
    this.source = null;
    this.state = 'inactive'; // 'inactive' | 'recording' | 'paused'

    // タイマー
    this.startTime = 0;
    this.elapsed = 0;
    this.timerInterval = null;

    // コールバック
    this.onStateChange = null;
    this.onTimeUpdate = null;
    this.onWaveformData = null;

    // 波形描画用
    this._animFrameId = null;
  }

  /**
   * 録音を開始する
   */
  async start() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      });

      // MediaRecorder セットアップ
      const mimeType = this._getSupportedMimeType();
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType: mimeType,
      });

      this.audioChunks = [];

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.start(1000); // 1秒ごとにデータ取得

      // Web Audio API セットアップ（波形表示用）
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.source = this.audioContext.createMediaStreamSource(this.stream);
      this.source.connect(this.analyser);

      // タイマー開始
      this.startTime = Date.now();
      this.elapsed = 0;
      this._startTimer();

      // 波形データの送信開始
      this._startWaveformLoop();

      this.state = 'recording';
      this._emitStateChange();

    } catch (error) {
      console.error('録音開始に失敗:', error);
      throw error;
    }
  }

  /**
   * 録音を一時停止する
   */
  pause() {
    if (this.state !== 'recording') return;

    this.mediaRecorder.pause();
    this.elapsed += Date.now() - this.startTime;
    this._stopTimer();
    this._stopWaveformLoop();

    this.state = 'paused';
    this._emitStateChange();
  }

  /**
   * 録音を再開する
   */
  resume() {
    if (this.state !== 'paused') return;

    this.mediaRecorder.resume();
    this.startTime = Date.now();
    this._startTimer();
    this._startWaveformLoop();

    this.state = 'recording';
    this._emitStateChange();
  }

  /**
   * 録音を停止する
   * @returns {Promise<Blob>} 録音した音声のBlob
   */
  stop() {
    return new Promise((resolve) => {
      if (this.state === 'inactive') {
        resolve(null);
        return;
      }

      this.mediaRecorder.onstop = () => {
        const mimeType = this._getSupportedMimeType();
        const blob = new Blob(this.audioChunks, { type: mimeType });
        this.audioChunks = [];
        resolve(blob);
      };

      this.mediaRecorder.stop();

      // タイマー停止
      if (this.state === 'recording') {
        this.elapsed += Date.now() - this.startTime;
      }
      this._stopTimer();
      this._stopWaveformLoop();

      // ストリーム解放
      if (this.stream) {
        this.stream.getTracks().forEach(track => track.stop());
        this.stream = null;
      }

      // Audio Context 解放
      if (this.audioContext) {
        this.audioContext.close();
        this.audioContext = null;
      }

      this.state = 'inactive';
      this._emitStateChange();
    });
  }

  /**
   * 現在の録音時間を取得（ミリ秒）
   */
  getElapsedTime() {
    if (this.state === 'recording') {
      return this.elapsed + (Date.now() - this.startTime);
    }
    return this.elapsed;
  }

  /**
   * 録音時間をフォーマット（HH:MM:SS）
   */
  getFormattedTime() {
    const totalMs = this.getElapsedTime();
    const totalSeconds = Math.floor(totalMs / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return [
      hours.toString().padStart(2, '0'),
      minutes.toString().padStart(2, '0'),
      seconds.toString().padStart(2, '0'),
    ].join(':');
  }

  /**
   * 波形データを取得（ビジュアライザー用）
   * @returns {Uint8Array|null}
   */
  getWaveformData() {
    if (!this.analyser) return null;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    return data;
  }

  // ---- Private ----

  _getSupportedMimeType() {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4',
    ];
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return 'audio/webm';
  }

  _startTimer() {
    this.timerInterval = setInterval(() => {
      if (this.onTimeUpdate) {
        this.onTimeUpdate(this.getFormattedTime());
      }
    }, 200);
  }

  _stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  _startWaveformLoop() {
    const loop = () => {
      if (this.state !== 'recording') return;
      const data = this.getWaveformData();
      if (data && this.onWaveformData) {
        this.onWaveformData(data);
      }
      this._animFrameId = requestAnimationFrame(loop);
    };
    loop();
  }

  _stopWaveformLoop() {
    if (this._animFrameId) {
      cancelAnimationFrame(this._animFrameId);
      this._animFrameId = null;
    }
  }

  _emitStateChange() {
    if (this.onStateChange) {
      this.onStateChange(this.state);
    }
  }
}
