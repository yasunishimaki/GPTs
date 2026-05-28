/**
 * MeetingApp - 会議記録アプリのメインコントローラー
 * 各モジュール（Recorder, Transcriber, Gemini, Exporter）を統合管理
 */
class MeetingApp {
  constructor() {
    // モジュール初期化
    this.recorder = new MeetingRecorder();
    this.transcriber = new SpeechTranscriber();
    this.gemini = new GeminiClient();
    this.exporter = new MarkdownExporter();

    // 状態
    this.audioBlob = null;
    this.minutesMarkdown = '';
    this.isGenerating = false;

    // IndexedDB（音声保存・履歴保存用）
    this.db = null;
    this._DB_NAME = 'MeetingScribeDB';
    this._DB_VERSION = 2;
    this._STORE_AUDIO = 'audio';
    this._STORE_HISTORY = 'history';

    // 履歴詳細で現在表示中のID
    this._viewingHistoryId = null;

    // DOM要素のキャッシュ
    this.elements = {};

    // 初期化
    this._init();
  }

  // ========== 初期化 ==========

  async _init() {
    this._cacheElements();
    this._bindEvents();
    this._loadSettings();
    this._checkBrowserSupport();
    this._updateDateTime();

    // 保存データの復元
    await this._initDB();
    this._restoreSession();
  }

  _cacheElements() {
    const $ = (id) => document.getElementById(id);

    this.elements = {
      // Header
      settingsBtn: $('settingsBtn'),
      clearSessionBtn: $('clearSessionBtn'),
      historyBtn: $('historyBtn'),

      // Meeting Info
      meetingTitle: $('meetingTitle'),
      meetingDate: $('meetingDate'),
      meetingParticipants: $('meetingParticipants'),

      // Recorder
      recordBtn: $('recordBtn'),
      recordBtnIcon: $('recordBtnIcon'),
      pauseBtn: $('pauseBtn'),
      stopBtn: $('stopBtn'),
      recordTimer: $('recordTimer'),
      statusDot: $('statusDot'),
      statusText: $('statusText'),
      waveformCanvas: $('waveformCanvas'),

      // Transcription
      transcriptionBody: $('transcriptionBody'),
      langSelect: $('langSelect'),

      // Minutes
      minutesBody: $('minutesBody'),
      generateBtn: $('generateBtn'),

      // Export
      exportMinutesBtn: $('exportMinutesBtn'),
      exportTranscriptBtn: $('exportTranscriptBtn'),
      exportAudioBtn: $('exportAudioBtn'),

      // Settings Modal
      settingsModal: $('settingsModal'),
      apiKeyInput: $('apiKeyInput'),
      saveSettingsBtn: $('saveSettingsBtn'),
      closeSettingsBtn: $('closeSettingsBtn'),
      clearApiKeyBtn: $('clearApiKeyBtn'),

      // History Modal
      historyModal: $('historyModal'),
      closeHistoryBtn: $('closeHistoryBtn'),
      historyList: $('historyList'),

      // History Detail Modal
      historyDetailModal: $('historyDetailModal'),
      closeHistoryDetailBtn: $('closeHistoryDetailBtn'),
      historyDetailTitle: $('historyDetailTitle'),
      historyDetailBody: $('historyDetailBody'),
      historyDetailDeleteBtn: $('historyDetailDeleteBtn'),
      historyDetailRestoreBtn: $('historyDetailRestoreBtn'),
      historyDetailExportBtn: $('historyDetailExportBtn'),

      // Toast
      toastContainer: $('toastContainer'),

      // Browser Warning
      browserWarning: $('browserWarning'),
    };
  }

  _bindEvents() {
    const { elements: el } = this;

    // Settings
    el.settingsBtn.addEventListener('click', () => this._openSettings());
    el.closeSettingsBtn.addEventListener('click', () => this._closeSettings());
    el.saveSettingsBtn.addEventListener('click', () => this._saveSettings());
    el.clearApiKeyBtn.addEventListener('click', () => this._clearApiKey());
    el.settingsModal.addEventListener('click', (e) => {
      if (e.target === el.settingsModal) this._closeSettings();
    });

    // Clear session
    el.clearSessionBtn.addEventListener('click', () => this._clearSession());

    // History
    el.historyBtn.addEventListener('click', () => this._openHistory());
    el.closeHistoryBtn.addEventListener('click', () => this._closeHistory());
    el.historyModal.addEventListener('click', (e) => {
      if (e.target === el.historyModal) this._closeHistory();
    });

    // History Detail
    el.closeHistoryDetailBtn.addEventListener('click', () => this._closeHistoryDetail());
    el.historyDetailModal.addEventListener('click', (e) => {
      if (e.target === el.historyDetailModal) this._closeHistoryDetail();
    });
    el.historyDetailDeleteBtn.addEventListener('click', () => this._deleteHistoryEntry());
    el.historyDetailRestoreBtn.addEventListener('click', () => this._restoreHistoryEntry());
    el.historyDetailExportBtn.addEventListener('click', () => this._exportHistoryEntry());

    // Recorder
    el.recordBtn.addEventListener('click', () => this._toggleRecord());
    el.pauseBtn.addEventListener('click', () => this._togglePause());
    el.stopBtn.addEventListener('click', () => this._stopRecording());

    // Recorder コールバック
    this.recorder.onStateChange = (state) => this._onRecorderStateChange(state);
    this.recorder.onTimeUpdate = (time) => this._onTimerUpdate(time);
    this.recorder.onWaveformData = (data) => this._drawWaveform(data);

    // Transcriber コールバック
    this.transcriber.onFinalResult = (entry) => this._onFinalTranscript(entry);
    this.transcriber.onInterimResult = (text) => this._onInterimTranscript(text);
    this.transcriber.onError = (error) => this._showToast(error.message, 'error');
    this.transcriber.onStatusChange = (status) => this._onTranscriberStatus(status);

    // Language
    el.langSelect.addEventListener('change', (e) => {
      this.transcriber.setLanguage(e.target.value);
    });

    // Meeting info の自動保存
    el.meetingTitle.addEventListener('input', () => this._saveSessionData());
    el.meetingDate.addEventListener('input', () => this._saveSessionData());
    el.meetingParticipants.addEventListener('input', () => this._saveSessionData());

    // Generate
    el.generateBtn.addEventListener('click', () => this._generateMinutes());

    // Export
    el.exportMinutesBtn.addEventListener('click', () => this._exportMinutes());
    el.exportTranscriptBtn.addEventListener('click', () => this._exportTranscription());
    el.exportAudioBtn.addEventListener('click', () => this._exportAudio());

    // キーボードショートカット
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'R') {
        e.preventDefault();
        if (this.recorder.state === 'inactive') {
          this._toggleRecord();
        } else {
          this._stopRecording();
        }
      }
    });
  }

  _loadSettings() {
    if (this.gemini.loadApiKey()) {
      this._showToast('APIキーを読み込みました', 'info');
    }
  }

  _checkBrowserSupport() {
    if (!SpeechTranscriber.isSupported()) {
      this.elements.browserWarning.classList.add('visible');
    }
  }

  _updateDateTime() {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 16);
    this.elements.meetingDate.value = dateStr;
  }

  // ========== IndexedDB ==========

  _initDB() {
    return new Promise((resolve) => {
      const request = indexedDB.open(this._DB_NAME, this._DB_VERSION);
      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(this._STORE_AUDIO)) {
          db.createObjectStore(this._STORE_AUDIO);
        }
        if (!db.objectStoreNames.contains(this._STORE_HISTORY)) {
          db.createObjectStore(this._STORE_HISTORY, { keyPath: 'id' });
        }
      };
      request.onsuccess = (e) => {
        this.db = e.target.result;
        resolve();
      };
      request.onerror = () => {
        console.warn('IndexedDB を開けませんでした。');
        resolve();
      };
    });
  }

  _saveAudioToDB(blob) {
    if (!this.db || !blob) return;
    const tx = this.db.transaction(this._STORE_AUDIO, 'readwrite');
    tx.objectStore(this._STORE_AUDIO).put(blob, 'lastAudio');
  }

  _loadAudioFromDB() {
    return new Promise((resolve) => {
      if (!this.db) { resolve(null); return; }
      const tx = this.db.transaction(this._STORE_AUDIO, 'readonly');
      const req = tx.objectStore(this._STORE_AUDIO).get('lastAudio');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  _clearAudioFromDB() {
    if (!this.db) return;
    const tx = this.db.transaction(this._STORE_AUDIO, 'readwrite');
    tx.objectStore(this._STORE_AUDIO).delete('lastAudio');
  }

  // ========== 履歴 (IndexedDB) ==========

  _saveToHistory(sessionData, audioBlob) {
    if (!this.db) return;
    const entry = {
      id: Date.now().toString(),
      meetingTitle: sessionData.meetingTitle || '無題の会議',
      meetingDate: sessionData.meetingDate || '',
      meetingParticipants: sessionData.meetingParticipants || '',
      transcriptionEntries: sessionData.transcriptionEntries || [],
      minutesMarkdown: sessionData.minutesMarkdown || '',
      recordTimer: sessionData.recordTimer || '00:00:00',
      savedAt: Date.now(),
      hasAudio: !!audioBlob,
    };

    const tx = this.db.transaction(this._STORE_HISTORY, 'readwrite');
    const store = tx.objectStore(this._STORE_HISTORY);
    store.put(entry);

    // 音声もあれば保存
    if (audioBlob) {
      const audioTx = this.db.transaction(this._STORE_AUDIO, 'readwrite');
      audioTx.objectStore(this._STORE_AUDIO).put(audioBlob, `history_audio_${entry.id}`);
    }
  }

  _getAllHistory() {
    return new Promise((resolve) => {
      if (!this.db) { resolve([]); return; }
      const tx = this.db.transaction(this._STORE_HISTORY, 'readonly');
      const req = tx.objectStore(this._STORE_HISTORY).getAll();
      req.onsuccess = () => {
        const results = req.result || [];
        // 新しい順にソート
        results.sort((a, b) => b.savedAt - a.savedAt);
        resolve(results);
      };
      req.onerror = () => resolve([]);
    });
  }

  _getHistoryEntry(id) {
    return new Promise((resolve) => {
      if (!this.db) { resolve(null); return; }
      const tx = this.db.transaction(this._STORE_HISTORY, 'readonly');
      const req = tx.objectStore(this._STORE_HISTORY).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  _deleteHistory(id) {
    return new Promise((resolve) => {
      if (!this.db) { resolve(); return; }
      const tx = this.db.transaction(this._STORE_HISTORY, 'readwrite');
      tx.objectStore(this._STORE_HISTORY).delete(id);
      // 音声も削除
      const audioTx = this.db.transaction(this._STORE_AUDIO, 'readwrite');
      audioTx.objectStore(this._STORE_AUDIO).delete(`history_audio_${id}`);
      tx.oncomplete = () => resolve();
    });
  }

  _getHistoryAudio(id) {
    return new Promise((resolve) => {
      if (!this.db) { resolve(null); return; }
      const tx = this.db.transaction(this._STORE_AUDIO, 'readonly');
      const req = tx.objectStore(this._STORE_AUDIO).get(`history_audio_${id}`);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  // ========== セッション保存・復元 ==========

  _saveSessionData() {
    const data = {
      meetingTitle: this.elements.meetingTitle.value,
      meetingDate: this.elements.meetingDate.value,
      meetingParticipants: this.elements.meetingParticipants.value,
      transcriptionEntries: this.transcriber.getEntries(),
      minutesMarkdown: this.minutesMarkdown,
      recordTimer: this.elements.recordTimer.textContent,
      savedAt: Date.now(),
    };
    localStorage.setItem('meeting_session', JSON.stringify(data));
  }

  _restoreSession() {
    const raw = localStorage.getItem('meeting_session');
    if (!raw) return;

    try {
      const data = JSON.parse(raw);

      if (Date.now() - data.savedAt > 24 * 60 * 60 * 1000) {
        localStorage.removeItem('meeting_session');
        return;
      }

      const hasData = (data.transcriptionEntries && data.transcriptionEntries.length > 0)
                    || data.minutesMarkdown;
      if (!hasData) return;

      if (data.meetingTitle) this.elements.meetingTitle.value = data.meetingTitle;
      if (data.meetingDate) this.elements.meetingDate.value = data.meetingDate;
      if (data.meetingParticipants) this.elements.meetingParticipants.value = data.meetingParticipants;
      if (data.recordTimer) this.elements.recordTimer.textContent = data.recordTimer;

      if (data.transcriptionEntries && data.transcriptionEntries.length > 0) {
        this.transcriber.entries = data.transcriptionEntries;
        this._renderRestoredTranscription(data.transcriptionEntries);
      }

      if (data.minutesMarkdown) {
        this.minutesMarkdown = data.minutesMarkdown;
        this._renderMinutesPreview(this.minutesMarkdown);
      }

      this._loadAudioFromDB().then((blob) => {
        if (blob) this.audioBlob = blob;
      });

      this._showToast('前回のセッションを復元しました', 'info');
    } catch (e) {
      console.warn('セッション復元に失敗:', e);
      localStorage.removeItem('meeting_session');
    }
  }

  _renderRestoredTranscription(entries) {
    const container = this.elements.transcriptionBody;
    const emptyMsg = container.querySelector('.transcription-empty');
    if (emptyMsg) emptyMsg.remove();

    entries.forEach((entry) => {
      const div = document.createElement('div');
      div.className = 'transcript-entry';
      div.innerHTML = `
        <span class="transcript-time">${entry.time}</span>
        <span class="transcript-text">${this._escapeHtml(entry.text)}</span>
      `;
      container.appendChild(div);
    });
  }

  _clearSession() {
    const entries = this.transcriber.getEntries();
    const hasData = (entries.length > 0) || this.minutesMarkdown;

    if (hasData) {
      if (!confirm('現在のセッションを履歴に保存してからクリアしますか？\n\n「OK」→ 保存してクリア\n「キャンセル」→ 保存せずクリア')) {
        // キャンセル = 保存せずクリア（さらに確認）
        if (!confirm('本当に保存せずにクリアしますか？データは失われます。')) {
          return;
        }
      } else {
        // OK = 履歴に保存してクリア
        const sessionData = {
          meetingTitle: this.elements.meetingTitle.value,
          meetingDate: this.elements.meetingDate.value,
          meetingParticipants: this.elements.meetingParticipants.value,
          transcriptionEntries: entries,
          minutesMarkdown: this.minutesMarkdown,
          recordTimer: this.elements.recordTimer.textContent,
        };
        this._saveToHistory(sessionData, this.audioBlob);
        this._showToast('セッションを履歴に保存しました', 'success');
      }
    }

    // データクリア
    localStorage.removeItem('meeting_session');
    this._clearAudioFromDB();
    this.audioBlob = null;
    this.minutesMarkdown = '';
    this.transcriber.clear();

    this.elements.meetingTitle.value = '';
    this.elements.meetingParticipants.value = '';
    this._updateDateTime();
    this.elements.recordTimer.textContent = '00:00:00';

    this.elements.transcriptionBody.innerHTML = `
      <div class="transcription-empty">
        <span class="icon">🎧</span>
        <p>録音を開始すると、ここにリアルタイムで<br>文字起こしが表示されます</p>
      </div>
    `;

    this.elements.minutesBody.innerHTML = `
      <div class="minutes-empty">
        <span class="icon">📝</span>
        <p>録音完了後、「議事録を生成」ボタンを押すと<br>AIが自動で議事録を作成します</p>
      </div>
    `;

    this._showToast('セッションをクリアしました', 'info');
  }

  // ========== 履歴UI ==========

  async _openHistory() {
    this.elements.historyModal.classList.add('active');
    await this._renderHistoryList();
  }

  _closeHistory() {
    this.elements.historyModal.classList.remove('active');
  }

  async _renderHistoryList() {
    const list = this.elements.historyList;
    const entries = await this._getAllHistory();

    if (entries.length === 0) {
      list.innerHTML = `
        <div class="history-empty">
          <span class="icon">📭</span>
          <p>保存された記録はありません</p>
        </div>
      `;
      return;
    }

    list.innerHTML = entries.map((entry) => {
      const date = new Date(entry.savedAt);
      const dateStr = date.toLocaleDateString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit' });
      const timeStr = date.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
      const entryCount = entry.transcriptionEntries ? entry.transcriptionEntries.length : 0;

      return `
        <div class="history-card" data-id="${entry.id}">
          <div class="history-card-info">
            <div class="history-card-title">${this._escapeHtml(entry.meetingTitle || '無題の会議')}</div>
            <div class="history-card-meta">
              <span>📅 ${dateStr} ${timeStr}</span>
              <span>⏱ ${entry.recordTimer || '--:--'}</span>
              <span>💬 ${entryCount}件</span>
            </div>
          </div>
          <div class="history-card-badges">
            ${entryCount > 0 ? '<span class="badge badge-blue">文字起こし</span>' : ''}
            ${entry.minutesMarkdown ? '<span class="badge badge-purple">議事録</span>' : ''}
            ${entry.hasAudio ? '<span class="badge badge-green">音声</span>' : ''}
          </div>
          <span class="history-card-arrow">→</span>
        </div>
      `;
    }).join('');

    // カードのクリックイベント
    list.querySelectorAll('.history-card').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.dataset.id;
        this._openHistoryDetail(id);
      });
    });
  }

  async _openHistoryDetail(id) {
    const entry = await this._getHistoryEntry(id);
    if (!entry) {
      this._showToast('記録が見つかりませんでした', 'error');
      return;
    }

    this._viewingHistoryId = id;
    const el = this.elements;

    // タイトル
    el.historyDetailTitle.textContent = `📄 ${entry.meetingTitle || '無題の会議'}`;

    // 詳細内容を構築
    const date = new Date(entry.savedAt);
    const dateStr = date.toLocaleString('ja-JP');
    const entryCount = entry.transcriptionEntries ? entry.transcriptionEntries.length : 0;

    let html = '';

    // 会議情報
    html += `
      <div class="history-detail-section">
        <h3>📋 会議情報</h3>
        <dl class="history-detail-info">
          <dt>会議名</dt><dd>${this._escapeHtml(entry.meetingTitle || '未設定')}</dd>
          <dt>日時</dt><dd>${entry.meetingDate ? new Date(entry.meetingDate).toLocaleString('ja-JP') : dateStr}</dd>
          <dt>参加者</dt><dd>${this._escapeHtml(entry.meetingParticipants || '未設定')}</dd>
          <dt>録音時間</dt><dd>${entry.recordTimer || '不明'}</dd>
          <dt>保存日時</dt><dd>${dateStr}</dd>
        </dl>
      </div>
    `;

    // 文字起こし
    if (entryCount > 0) {
      const transcriptHtml = entry.transcriptionEntries.map((e) =>
        `<strong style="color:var(--accent-purple)">[${e.time}]</strong> ${this._escapeHtml(e.text)}`
      ).join('<br>');

      html += `
        <div class="history-detail-section">
          <h3>📄 文字起こし（${entryCount}件）</h3>
          <div class="history-detail-transcript">${transcriptHtml}</div>
        </div>
      `;
    }

    // 議事録
    if (entry.minutesMarkdown) {
      const minutesHtml = this._markdownToHtml(entry.minutesMarkdown);
      html += `
        <div class="history-detail-section">
          <h3>✨ AI議事録</h3>
          <div class="history-detail-minutes">${minutesHtml}</div>
        </div>
      `;
    }

    // 音声
    if (entry.hasAudio) {
      html += `
        <div class="history-detail-section">
          <h3>🔊 音声データ</h3>
          <p style="font-size:0.8rem; color:var(--text-muted);">音声データが保存されています。「復元して使用」で音声ファイルもダウンロードできます。</p>
        </div>
      `;
    }

    el.historyDetailBody.innerHTML = html;

    // 議事録がない場合はMDダウンロードボタンを無効化
    el.historyDetailExportBtn.disabled = !entry.minutesMarkdown;

    el.historyDetailModal.classList.add('active');
  }

  _closeHistoryDetail() {
    this.elements.historyDetailModal.classList.remove('active');
    this._viewingHistoryId = null;
  }

  async _deleteHistoryEntry() {
    if (!this._viewingHistoryId) return;
    if (!confirm('この記録を削除しますか？')) return;

    await this._deleteHistory(this._viewingHistoryId);
    this._closeHistoryDetail();
    await this._renderHistoryList();
    this._showToast('記録を削除しました', 'info');
  }

  async _restoreHistoryEntry() {
    if (!this._viewingHistoryId) return;

    const entry = await this._getHistoryEntry(this._viewingHistoryId);
    if (!entry) return;

    // 現在のセッションにデータがあれば確認
    const currentEntries = this.transcriber.getEntries();
    if (currentEntries.length > 0 || this.minutesMarkdown) {
      if (!confirm('現在のセッションを上書きして復元しますか？\n現在のデータは失われます。')) {
        return;
      }
    }

    // 復元
    this.elements.meetingTitle.value = entry.meetingTitle || '';
    this.elements.meetingDate.value = entry.meetingDate || '';
    this.elements.meetingParticipants.value = entry.meetingParticipants || '';
    this.elements.recordTimer.textContent = entry.recordTimer || '00:00:00';

    this.transcriber.entries = entry.transcriptionEntries || [];
    this.minutesMarkdown = entry.minutesMarkdown || '';

    // UI更新
    this.elements.transcriptionBody.innerHTML = '';
    if (entry.transcriptionEntries && entry.transcriptionEntries.length > 0) {
      this._renderRestoredTranscription(entry.transcriptionEntries);
    } else {
      this.elements.transcriptionBody.innerHTML = `
        <div class="transcription-empty">
          <span class="icon">🎧</span>
          <p>録音を開始すると、ここにリアルタイムで<br>文字起こしが表示されます</p>
        </div>
      `;
    }

    if (entry.minutesMarkdown) {
      this._renderMinutesPreview(entry.minutesMarkdown);
    } else {
      this.elements.minutesBody.innerHTML = `
        <div class="minutes-empty">
          <span class="icon">📝</span>
          <p>録音完了後、「議事録を生成」ボタンを押すと<br>AIが自動で議事録を作成します</p>
        </div>
      `;
    }

    // 音声復元
    const audioBlob = await this._getHistoryAudio(this._viewingHistoryId);
    if (audioBlob) {
      this.audioBlob = audioBlob;
      this._saveAudioToDB(audioBlob);
    }

    this._saveSessionData();
    this._closeHistoryDetail();
    this._closeHistory();
    this._showToast('記録を復元しました', 'success');
  }

  async _exportHistoryEntry() {
    if (!this._viewingHistoryId) return;

    const entry = await this._getHistoryEntry(this._viewingHistoryId);
    if (!entry || !entry.minutesMarkdown) {
      this._showToast('議事録データがありません', 'error');
      return;
    }

    this.exporter.exportMinutes(entry.minutesMarkdown, entry.meetingTitle);
    this._showToast('議事録をダウンロードしました', 'success');
  }

  // ========== 録音制御 ==========

  async _toggleRecord() {
    if (this.recorder.state === 'inactive') {
      try {
        await this.recorder.start();
        this.transcriber.start(Date.now());
        this._showToast('録音を開始しました', 'success');
      } catch (error) {
        this._showToast('マイクにアクセスできません: ' + error.message, 'error');
      }
    }
  }

  _togglePause() {
    if (this.recorder.state === 'recording') {
      this.recorder.pause();
      this.transcriber.stop();
      this._saveSessionData();
      this._showToast('録音を一時停止しました', 'info');
    } else if (this.recorder.state === 'paused') {
      this.recorder.resume();
      this.transcriber.start(this.transcriber.recordingStartTime);
      this._showToast('録音を再開しました', 'success');
    }
  }

  async _stopRecording() {
    if (this.recorder.state === 'inactive') return;

    this.audioBlob = await this.recorder.stop();
    this.transcriber.stop();

    // 自動保存
    this._saveSessionData();
    this._saveAudioToDB(this.audioBlob);

    this._showToast('録音を停止しました。議事録を生成できます。', 'success');
    this._clearWaveform();
  }

  _onRecorderStateChange(state) {
    const { elements: el } = this;

    switch (state) {
      case 'recording':
        el.recordBtn.classList.add('recording');
        el.recordBtnIcon.textContent = '🎙️';
        el.recordBtn.disabled = true;
        el.pauseBtn.disabled = false;
        el.pauseBtn.textContent = '⏸ 一時停止';
        el.stopBtn.disabled = false;
        el.statusDot.className = 'status-dot recording';
        el.statusText.textContent = '録音中...';
        break;

      case 'paused':
        el.recordBtn.classList.remove('recording');
        el.recordBtn.disabled = true;
        el.pauseBtn.textContent = '▶ 再開';
        el.statusDot.className = 'status-dot active';
        el.statusText.textContent = '一時停止中';
        break;

      case 'inactive':
        el.recordBtn.classList.remove('recording');
        el.recordBtnIcon.textContent = '🎤';
        el.recordBtn.disabled = false;
        el.pauseBtn.disabled = true;
        el.pauseBtn.textContent = '⏸ 一時停止';
        el.stopBtn.disabled = true;
        el.statusDot.className = 'status-dot';
        el.statusText.textContent = '待機中';
        break;
    }
  }

  _onTimerUpdate(time) {
    this.elements.recordTimer.textContent = time;
  }

  // ========== 波形描画 ==========

  _drawWaveform(data) {
    const canvas = this.elements.waveformCanvas;
    const ctx = canvas.getContext('2d');

    if (canvas.width !== canvas.offsetWidth) {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    }

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    const barCount = Math.min(data.length, 64);
    const barWidth = (width / barCount) * 0.7;
    const gap = (width / barCount) * 0.3;

    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, '#8b5cf6');
    gradient.addColorStop(0.5, '#6366f1');
    gradient.addColorStop(1, '#3b82f6');

    for (let i = 0; i < barCount; i++) {
      const value = data[Math.floor(i * data.length / barCount)] / 255;
      const barHeight = Math.max(2, value * height * 0.9);

      const x = i * (barWidth + gap);
      const y = (height - barHeight) / 2;

      ctx.fillStyle = gradient;
      ctx.globalAlpha = 0.4 + value * 0.6;
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  _clearWaveform() {
    const canvas = this.elements.waveformCanvas;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  // ========== 文字起こし ==========

  _onFinalTranscript(entry) {
    const container = this.elements.transcriptionBody;

    const emptyMsg = container.querySelector('.transcription-empty');
    if (emptyMsg) emptyMsg.remove();

    const interim = container.querySelector('.interim');
    if (interim) interim.closest('.transcript-entry')?.remove();

    const div = document.createElement('div');
    div.className = 'transcript-entry';
    div.innerHTML = `
      <span class="transcript-time">${entry.time}</span>
      <span class="transcript-text">${this._escapeHtml(entry.text)}</span>
    `;
    container.appendChild(div);

    container.scrollTop = container.scrollHeight;

    // 自動保存
    this._saveSessionData();
  }

  _onInterimTranscript(text) {
    if (!text) return;

    const container = this.elements.transcriptionBody;

    let interimEl = container.querySelector('.interim');
    if (!interimEl) {
      const emptyMsg = container.querySelector('.transcription-empty');
      if (emptyMsg) emptyMsg.remove();

      const div = document.createElement('div');
      div.className = 'transcript-entry';
      div.innerHTML = `
        <span class="transcript-time">...</span>
        <span class="transcript-text interim"></span>
      `;
      container.appendChild(div);
      interimEl = div.querySelector('.interim');
    }

    interimEl.textContent = text;
    container.scrollTop = container.scrollHeight;
  }

  _onTranscriberStatus(status) {
    // ステータスに基づくUI更新は _onRecorderStateChange で処理
  }

  // ========== 議事録生成 ==========

  async _generateMinutes() {
    if (this.isGenerating) return;

    const entries = this.transcriber.getEntries();
    if (entries.length === 0) {
      this._showToast('文字起こしデータがありません。まず録音を行ってください。', 'error');
      return;
    }

    if (!this.gemini.hasApiKey()) {
      this._showToast('Gemini APIキーを設定してください。', 'error');
      this._openSettings();
      return;
    }

    this.isGenerating = true;
    this.elements.generateBtn.disabled = true;

    this.elements.minutesBody.innerHTML = `
      <div class="generating-indicator">
        <div class="typing-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>
        <p style="color: var(--text-secondary); font-size: 0.85rem;">AIが議事録を生成中...</p>
      </div>
    `;

    try {
      const meetingInfo = {
        title: this.elements.meetingTitle.value,
        date: this.elements.meetingDate.value
          ? new Date(this.elements.meetingDate.value).toLocaleString('ja-JP')
          : new Date().toLocaleString('ja-JP'),
        participants: this.elements.meetingParticipants.value,
        duration: this.elements.recordTimer.textContent,
      };

      const transcription = this.transcriber.getTimestampedText();
      this.minutesMarkdown = await this.gemini.generateMinutes(transcription, meetingInfo);

      this._renderMinutesPreview(this.minutesMarkdown);
      this._saveSessionData();

      this._showToast('議事録を生成しました！', 'success');

    } catch (error) {
      this.elements.minutesBody.innerHTML = `
        <div class="minutes-empty">
          <span class="icon">⚠️</span>
          <p>${this._escapeHtml(error.message)}</p>
        </div>
      `;
      this._showToast(error.message, 'error');

    } finally {
      this.isGenerating = false;
      this.elements.generateBtn.disabled = false;
    }
  }

  _markdownToHtml(markdown) {
    let html = markdown
      .replace(/^```markdown\s*/gm, '')
      .replace(/^```\s*$/gm, '')
      .replace(/^### (.+)$/gm, '<h3>$1</h3>')
      .replace(/^## (.+)$/gm, '<h2>$1</h2>')
      .replace(/^# (.+)$/gm, '<h1>$1</h1>')
      .replace(/^- \[ \] (.+)$/gm, '<li>☐ $1</li>')
      .replace(/^- \[x\] (.+)$/gm, '<li>☑ $1</li>')
      .replace(/^- (.+)$/gm, '<li>$1</li>')
      .replace(/^\* (.+)$/gm, '<li>$1</li>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/^---$/gm, '<hr>')
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br>');

    html = html.replace(/((?:<li>.*?<\/li>\s*)+)/g, '<ul>$1</ul>');
    return html;
  }

  _renderMinutesPreview(markdown) {
    const html = this._markdownToHtml(markdown);
    this.elements.minutesBody.innerHTML = `
      <div class="minutes-preview">
        <p>${html}</p>
      </div>
    `;
  }

  // ========== エクスポート ==========

  _exportMinutes() {
    if (!this.minutesMarkdown) {
      this._showToast('議事録が生成されていません。', 'error');
      return;
    }
    try {
      this.exporter.exportMinutes(this.minutesMarkdown, this.elements.meetingTitle.value);
      this._showToast('議事録をダウンロードしました', 'success');
    } catch (error) {
      this._showToast(error.message, 'error');
    }
  }

  _exportTranscription() {
    const entries = this.transcriber.getEntries();
    if (entries.length === 0) {
      this._showToast('文字起こしデータがありません。', 'error');
      return;
    }
    try {
      this.exporter.exportTranscription(entries, this.elements.meetingTitle.value);
      this._showToast('文字起こしをダウンロードしました', 'success');
    } catch (error) {
      this._showToast(error.message, 'error');
    }
  }

  _exportAudio() {
    if (!this.audioBlob) {
      this._showToast('音声データがありません。', 'error');
      return;
    }
    try {
      this.exporter.exportAudio(this.audioBlob, this.elements.meetingTitle.value);
      this._showToast('音声ファイルをダウンロードしました', 'success');
    } catch (error) {
      this._showToast(error.message, 'error');
    }
  }

  // ========== 設定 ==========

  _openSettings() {
    this.elements.settingsModal.classList.add('active');
    if (this.gemini.hasApiKey()) {
      this.elements.apiKeyInput.value = this.gemini.apiKey;
    }
  }

  _closeSettings() {
    this.elements.settingsModal.classList.remove('active');
  }

  _saveSettings() {
    const key = this.elements.apiKeyInput.value.trim();
    if (!key) {
      this._showToast('APIキーを入力してください。', 'error');
      return;
    }
    this.gemini.setApiKey(key);
    this.gemini.saveApiKey();
    this._closeSettings();
    this._showToast('APIキーを保存しました', 'success');
  }

  _clearApiKey() {
    this.gemini.clearApiKey();
    this.elements.apiKeyInput.value = '';
    this._showToast('APIキーを削除しました', 'info');
  }

  // ========== ユーティリティ ==========

  _showToast(message, type = 'info') {
    const container = this.elements.toastContainer;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = { success: '✅', error: '❌', info: 'ℹ️' };
    toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span> <span>${this._escapeHtml(message)}</span>`;

    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  _escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

// ========== アプリ起動 ==========
document.addEventListener('DOMContentLoaded', () => {
  window.app = new MeetingApp();
});
