import { useState, useRef, useEffect } from "react";

// ============================================================
// ステップ定義（レベル別）
// ============================================================
const STEPS = {
  1: [
    { id: "situation", label: "現状整理", placeholder: "現状をどう捉えますか？\n例）売上低下の背景・外部環境・前提条件など" },
    { id: "issue",     label: "課題特定", placeholder: "根本的な課題は何だと思いますか？\n例）原因の仮説、問題の優先順位など" },
    { id: "solution",  label: "解決策",   placeholder: "どんな解決策を提案しますか？\n例）具体的な施策・実行ステップなど" },
  ],
  2: [
    { id: "situation", label: "現状分析", placeholder: "現状をどう分析しますか？\n例）売上・コスト・市場環境・競合など" },
    { id: "issue",     label: "課題特定", placeholder: "課題はどこにありますか？\n例）ボトルネック・根本原因の特定など" },
    { id: "solution",  label: "解決策",   placeholder: "解決策を提案してください。\n例）施策の方向性・優先度など" },
    { id: "summary",   label: "まとめ",   placeholder: "最終的な結論を簡潔にまとめてください。\n例）一番伝えたいメッセージ・次のアクションなど" },
  ],
  3: [
    { id: "conclusion", label: "結論・仮説",      placeholder: "最初に結論と仮説を述べてください。\n例）○○すべき、なぜなら〜という仮説を持っているから" },
    { id: "situation",  label: "現状分析",        placeholder: "現状を多角的に分析してください。\n例）市場・競合・自社・マクロ環境など" },
    { id: "issue",      label: "課題特定",        placeholder: "課題を構造的に特定してください。\n例）本質的な問題は何か、Why So? で深掘りする" },
    { id: "solution",   label: "解決策",          placeholder: "解決策を具体的に提示してください。\n例）施策の方向性・変革のポイントなど" },
    { id: "priority",   label: "優先順位・実行計画", placeholder: "どの順番で何をしますか？\n例）短期・中期・長期の施策、リソース配分など" },
    { id: "summary",    label: "まとめ・提言",    placeholder: "コンサルタントとしての最終提言を述べてください。\n例）経営者に一番伝えたいメッセージ" },
  ],
};

// ============================================================
// 問題ライブラリ（ここに追加するだけで反映）
// ============================================================
const CASE_LIBRARY = [
  {
    id: 1, level: 1, industry: "カフェ", title: "売上低下の原因分析",
    question: "駅前のカフェの売上が半年で20%落ちた。原因と対策を考えてください。",
    hints: ["3C分析（自社・競合・顧客）で整理してみましょう", "売上＝客数×客単価 に分解できます"],
    evaluationFocus: ["論理の一貫性", "フレームワーク活用", "実行可能性"],
  },
  {
    id: 2, level: 1, industry: "コンビニ", title: "来客数増加施策",
    question: "大学構内のコンビニで「夕方17時以降の来客数を増やす」施策を提案してください。",
    hints: ["ターゲット顧客は誰ですか？", "来ない理由と来る理由を整理しましょう"],
    evaluationFocus: ["論理の一貫性", "構造化", "実行可能性"],
  },
  {
    id: 3, level: 1, industry: "アパレル", title: "EC参入の検討",
    question: "地方の若者向けアパレルショップがEC参入を検討しています。やるべきか、やるとしたら何から始めるか答えてください。",
    hints: ["Yes/Noの結論から始めましょう", "参入メリット・デメリットを整理してみましょう"],
    evaluationFocus: ["論理の一貫性", "構造化", "実行可能性"],
  },
  {
    id: 4, level: 2, industry: "外食", title: "ファミレス利益低下の改善",
    question: "国内大手ファミレスチェーンの営業利益が3年連続で低下しています。原因を特定し、改善策を提案してください。",
    hints: [], evaluationFocus: ["論理の一貫性", "数値・定量思考", "仮説の質", "まとめの明確さ"],
  },
  {
    id: 5, level: 2, industry: "製造", title: "東南アジア市場参入判断",
    question: "中堅家電メーカーが東南アジアへの市場参入を検討しています。参入すべきか、判断軸と進め方を示してください。",
    hints: [], evaluationFocus: ["論理の一貫性", "実行可能性", "仮説の質", "まとめの明確さ"],
  },
  {
    id: 6, level: 2, industry: "小売", title: "PB商品売上1.5倍戦略",
    question: "ドラッグストアチェーンがPB商品の売上を2年で1.5倍にしたい。戦略を立ててください。",
    hints: [], evaluationFocus: ["数値・定量思考", "構造化", "実行可能性", "まとめの明確さ"],
  },
  {
    id: 7, level: 3, industry: "物流", title: "中堅物流会社の変革提言",
    question: "日本の物流業界は2024年問題で深刻な人手不足に陥っています。あなたが戦略コンサルなら、中堅物流会社にどんな変革を提言しますか？",
    hints: [], evaluationFocus: ["仮説の質", "数値・定量思考", "実行可能性", "提言の独自性"],
  },
  {
    id: 8, level: 3, industry: "金融", title: "地方銀行の生存戦略",
    question: "地方銀行の収益モデルが崩壊しつつあります。10年後も生き残るためのビジネスモデルを設計してください。",
    hints: [], evaluationFocus: ["仮説の質", "構造化", "実行可能性", "提言の独自性"],
  },
  {
    id: 9, level: 3, industry: "教育", title: "学習塾の事業ポートフォリオ再設計",
    question: "少子化が進む中、大手学習塾が2030年に向けて事業ポートフォリオを再設計しようとしています。どう構想しますか？",
    hints: [], evaluationFocus: ["仮説の質", "数値・定量思考", "構造化", "提言の独自性"],
  },
];

const LEVEL_CONFIG = {
  1: { label: "Level 1", sublabel: "ビジネス思考入門",   color: "#4ade80", bg: "rgba(74,222,128,0.12)",   timeLimit: null },
  2: { label: "Level 2", sublabel: "ケース面接基礎",     color: "#fb923c", bg: "rgba(251,146,60,0.12)",   timeLimit: 12 * 60 },
  3: { label: "Level 3", sublabel: "コンサルタント思考", color: "#f472b6", bg: "rgba(244,114,182,0.12)", timeLimit: 15 * 60 },
};

// ============================================================
// API
// ============================================================
async function callClaude(systemPrompt, userMessage, apiKey) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1800,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || "APIエラー");
  return data.content?.[0]?.text || "エラーが発生しました。";
}

function buildFeedbackPrompt(caseItem) {
  const level = caseItem.level;

  const levelNote = level === 1
    ? `【重要】この回答はアプリが用意した3ステップ（現状整理→課題特定→解決策）に沿って入力されています。
- 「ステップで整理できた」「構造化できた」は当然のことなので絶対に褒めないでください
- 褒める対象は各ステップの中身の質——視点の広さ・着眼点の鋭さ・仮説の具体性・解決策の独自性——に限定してください
- 評価軸：${caseItem.evaluationFocus.join("、")}`
    : level === 2
    ? `【重要】この回答は4ステップ（現状分析→課題特定→解決策→まとめ）で提出されています。
- ステップ間の論理のつながりを重視してください
- 「まとめ」ステップで結論が明確に述べられているかを「まとめの明確さ」として評価してください
- 評価軸：${caseItem.evaluationFocus.join("、")}`
    : `【重要】この回答は6ステップ（結論・仮説→現状分析→課題特定→解決策→優先順位・実行計画→まとめ・提言）で提出されています。
- 「結論・仮説」ステップで最初に仮説が立てられているかを確認してください
- 仮説の鋭さ・提言の独自性・実行計画の具体性を特に重視してください
- 評価軸：${caseItem.evaluationFocus.join("、")}`;

  const toneNote = `【フィードバックの姿勢】
就活生・学生が対象です。やる気が出るよう、褒める点6：改善点4の割合で伝えてください。
- good_pointsは必ず3つ、各ステップの中身を具体的に褒めてください
- improvement_pointsは最大2つに絞り「〜するともっとよくなる」という前向きな表現にしてください
- next_adviceは励ましの言葉で締めてください`;

  const interviewTipNote = `【面接本番アドバイス】
interview_tipには、この回答内容をもとに「面接で口頭で答えるなら結論ファーストでこのように答えるとよい」という例文を1〜2文で生成してください。
例：「面接では『私は〇〇が主因だと考えます。理由は△△と□□の2点です。』と最初に述べてから説明すると印象が良くなります。」`;

  return `あなたはビジネスケース面接のコーチです。学生が次も頑張りたくなるフィードバックをしてください。

【ケース問題】${caseItem.question}

${levelNote}

${toneNote}

${interviewTipNote}

以下のJSON形式のみで回答してください（コードブロック不要）：
{
  "scores": {
    "論理の一貫性": <1-5>,
    "構造化": <1-5>,
    "仮説の質": <1-5>,
    "実行可能性": <1-5>,
    "まとめの明確さ": <1-5>,
    "提言の独自性": <1-5>,
    "フレームワーク活用": <1-5>,
    "数値・定量思考": <1-5>
  },
  "good_points": ["具体的な良かった点1", "良かった点2", "良かった点3"],
  "improvement_points": ["前向きな改善提案1", "前向きな改善提案2"],
  "model_outline": ["モデル回答の骨子1", "骨子2", "骨子3"],
  "next_advice": "励ましを込めた次回への一言",
  "interview_tip": "面接で口頭で答える場合の結論ファースト例文"
}
evaluationFocusに含まれない評価軸は 0 にしてください。`;
}

// ============================================================
// 小コンポーネント
// ============================================================
function LevelBadge({ level, size = "sm" }) {
  const cfg = LEVEL_CONFIG[level];
  return (
    <span style={{
      background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}`,
      borderRadius: 20, padding: size === "lg" ? "6px 14px" : "3px 10px",
      fontSize: size === "lg" ? 13 : 11, fontWeight: 700, letterSpacing: "0.05em",
    }}>{cfg.label}</span>
  );
}

function ScoreBar({ label, value, color }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4, fontSize: 13 }}>
        <span style={{ color: "#cbd5e1" }}>{label}</span>
        <span style={{ color, fontWeight: 700 }}>{value} / 5</span>
      </div>
      <div style={{ background: "#1e293b", borderRadius: 4, height: 6, overflow: "hidden" }}>
        <div style={{ width: `${(value / 5) * 100}%`, height: "100%", background: color, borderRadius: 4, transition: "width 0.8s cubic-bezier(.4,0,.2,1)" }} />
      </div>
    </div>
  );
}

function Timer({ seconds, limit }) {
  const remaining = limit - seconds;
  const pct = Math.max(0, (remaining / limit) * 100);
  const over = remaining < 0;
  const abs = Math.abs(remaining);
  const color = pct > 50 ? "#4ade80" : pct > 20 ? "#fb923c" : "#f87171";
  return (
    <div style={{ textAlign: "right", minWidth: 90 }}>
      <div style={{ fontSize: 22, fontWeight: 800, color: over ? "#f87171" : color, fontFamily: "monospace" }}>
        {over ? "+" : ""}{Math.floor(abs / 60)}:{String(abs % 60).padStart(2, "0")}
      </div>
      <div style={{ background: "#1e293b", borderRadius: 3, height: 3, marginTop: 4, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: color, transition: "width 1s linear" }} />
      </div>
    </div>
  );
}

function StepNav({ steps, currentIdx, answers, color, onSelect }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, width: 148, flexShrink: 0 }}>
      {steps.map((step, i) => {
        const filled = (answers[step.id] || "").trim().length > 0;
        const active = i === currentIdx;
        return (
          <button key={step.id} onClick={() => onSelect(i)} style={{
            background: active ? `${color}18` : "transparent",
            border: `1px solid ${active ? color : "#1e293b"}`,
            borderRadius: 8, padding: "10px 12px", cursor: "pointer",
            textAlign: "left", transition: "all 0.15s",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{
                width: 20, height: 20, borderRadius: "50%", flexShrink: 0,
                background: filled ? color : active ? `${color}25` : "#1e293b",
                border: `2px solid ${filled ? color : active ? color : "#334155"}`,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 10, color: filled ? "#0f172a" : color, fontWeight: 800,
              }}>
                {filled ? "✓" : i + 1}
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: active ? 700 : 500, color: active ? color : filled ? "#94a3b8" : "#475569", lineHeight: 1.3 }}>
                  {step.label}
                </div>
                {filled && !active && <div style={{ fontSize: 10, color: "#334155", marginTop: 1 }}>入力済</div>}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ============================================================
// Main App
// ============================================================
export default function App() {
  const envKey = typeof import.meta !== "undefined" ? (import.meta.env?.VITE_ANTHROPIC_API_KEY || "") : "";
  const [screen, setScreen] = useState(envKey ? "home" : "apikey");
  const [apiKey, setApiKey] = useState(envKey);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [apiKeyError, setApiKeyError] = useState("");
  const [apiKeyChecking, setApiKeyChecking] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState(null);
  const [selectedCase, setSelectedCase] = useState(null);
  const [stepAnswers, setStepAnswers] = useState({});
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [timerSecs, setTimerSecs] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (timerRunning) {
      timerRef.current = setInterval(() => setTimerSecs(s => s + 1), 1000);
    } else clearInterval(timerRef.current);
    return () => clearInterval(timerRef.current);
  }, [timerRunning]);

  function startInterview(caseItem) {
    setSelectedCase(caseItem);
    setStepAnswers({});
    setCurrentStepIdx(0);
    setShowHint(false);
    setTimerSecs(0);
    setFeedback(null);
    setScreen("interview");
    if (LEVEL_CONFIG[caseItem.level].timeLimit) setTimerRunning(true);
  }

  async function submitAnswer() {
    setTimerRunning(false);
    setLoading(true);
    try {
      const steps = STEPS[selectedCase.level];
      const fullAnswer = steps.map(s => `【${s.label}】\n${stepAnswers[s.id] || "（未入力）"}`).join("\n\n");
      const raw = await callClaude(buildFeedbackPrompt(selectedCase), `【私の回答】\n${fullAnswer}`, apiKey);
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("JSONが見つかりませんでした。\n\nAIの応答:\n" + raw.slice(0, 300));
      const parsed = JSON.parse(jsonMatch[0]);
      setFeedback(parsed);
      setScreen("feedback");
    } catch (e) {
      console.error("feedback error:", e);
      alert("フィードバック生成に失敗しました。\n" + (e?.message || String(e)));
    } finally {
      setLoading(false);
    }
  }

  async function handleApiKeySubmit() {
    if (!apiKeyInput.trim()) return;
    setApiKeyChecking(true);
    setApiKeyError("");
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKeyInput.trim(),
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 10,
          messages: [{ role: "user", content: "hi" }],
        }),
      });
      const data = await res.json();
      if (data.error) {
        setApiKeyError("APIキーが無効です：" + (data.error.message || "認証エラー"));
      } else {
        setApiKey(apiKeyInput.trim());
        setScreen("home");
      }
    } catch {
      setApiKeyError("接続に失敗しました。APIキーを確認してください。");
    } finally {
      setApiKeyChecking(false);
    }
  }

  if (screen === "apikey") return (
    <div style={S.root}>
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "80px 24px 40px", textAlign: "center" }}>
        <div style={S.homeTag}>AI CASE INTERVIEW</div>
        <h1 style={{ ...S.homeTitle, fontSize: "clamp(28px,6vw,40px)", marginBottom: 12 }}>APIキーを入力</h1>
        <p style={{ fontSize: 14, color: "#64748b", lineHeight: 1.8, marginBottom: 32 }}>
          このアプリはAnthropicのAPIキーが必要です。<br />
          <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer"
            style={{ color: "#f472b6", textDecoration: "none" }}>
            console.anthropic.com
          </a> で取得できます。<br />
          キーはこのセッション中のみ使用され、保存されません。
        </p>
        <div style={{ textAlign: "left", marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: "#475569", marginBottom: 6, letterSpacing: "0.05em" }}>ANTHROPIC API KEY</div>
          <input
            type="password"
            value={apiKeyInput}
            onChange={e => { setApiKeyInput(e.target.value); setApiKeyError(""); }}
            onKeyDown={e => e.key === "Enter" && handleApiKeySubmit()}
            placeholder="sk-ant-..."
            style={{
              width: "100%", background: "rgba(255,255,255,0.04)", border: "1px solid #1e293b",
              borderRadius: 8, color: "#e2e8f0", fontSize: 14, padding: "12px 14px",
              outline: "none", fontFamily: "monospace", boxSizing: "border-box",
              transition: "border-color 0.2s",
            }}
            onFocus={e => e.target.style.borderColor = "#f472b6"}
            onBlur={e => e.target.style.borderColor = "#1e293b"}
          />
        </div>
        {apiKeyError && (
          <div style={{ fontSize: 13, color: "#f87171", marginBottom: 12, textAlign: "left" }}>⚠ {apiKeyError}</div>
        )}
        <button
          onClick={handleApiKeySubmit}
          disabled={!apiKeyInput.trim() || apiKeyChecking}
          style={{
            width: "100%", border: "none", borderRadius: 8, padding: "14px",
            background: apiKeyInput.trim() ? "#f472b6" : "#1e293b",
            color: apiKeyInput.trim() ? "#0f172a" : "#334155",
            fontSize: 15, fontWeight: 700, cursor: apiKeyInput.trim() ? "pointer" : "default",
            transition: "background 0.2s",
          }}
        >
          {apiKeyChecking ? "確認中..." : "確認して始める →"}
        </button>
        <div style={{ marginTop: 20, fontSize: 12, color: "#334155" }}>
          ※ APIキーは画面を閉じると消えます
        </div>
      </div>
    </div>
  );

  if (screen === "home") return (
    <div style={S.root}>
      <div style={S.homeWrap}>
        <div style={S.homeTag}>AI CASE INTERVIEW</div>
        <h1 style={S.homeTitle}>ケース面接<br />練習室</h1>
        <p style={S.homeDesc}>ビジネス課題を提示し、AIがリアルタイムでフィードバック。<br />就活からコンサル志望まで、3段階で実力を磨こう。</p>
        <div style={S.levelGrid}>
          {[1, 2, 3].map(lv => {
            const cfg = LEVEL_CONFIG[lv];
            const count = CASE_LIBRARY.filter(c => c.level === lv).length;
            const stepCount = STEPS[lv].length;
            return (
              <button key={lv} style={{ ...S.levelCard, borderColor: cfg.color }}
                onClick={() => { setSelectedLevel(lv); setScreen("select"); }}
                onMouseEnter={e => e.currentTarget.style.background = cfg.bg}
                onMouseLeave={e => e.currentTarget.style.background = "rgba(255,255,255,0.03)"}
              >
                <LevelBadge level={lv} size="lg" />
                <div style={{ fontSize: 17, fontWeight: 700, marginTop: 10, color: "#f1f5f9" }}>{cfg.sublabel}</div>
                <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>{count}問 / {stepCount}ステップ</div>
                {cfg.timeLimit && <div style={{ fontSize: 11, color: cfg.color, marginTop: 6 }}>⏱ {cfg.timeLimit / 60}分</div>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  if (screen === "select") {
    const cases = CASE_LIBRARY.filter(c => c.level === selectedLevel);
    const cfg = LEVEL_CONFIG[selectedLevel];
    return (
      <div style={S.root}>
        <div style={S.inner}>
          <button style={S.back} onClick={() => setScreen("home")}>← 戻る</button>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
            <LevelBadge level={selectedLevel} size="lg" />
            <span style={{ fontSize: 20, fontWeight: 800, color: "#f1f5f9" }}>{cfg.sublabel}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {cases.map(c => (
              <button key={c.id} style={S.caseCard} onClick={() => startInterview(c)}
                onMouseEnter={e => e.currentTarget.style.borderColor = cfg.color}
                onMouseLeave={e => e.currentTarget.style.borderColor = "#1e293b"}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontSize: 11, color: "#64748b", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.08em" }}>{c.industry}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: "#f1f5f9", marginBottom: 6 }}>{c.title}</div>
                    <div style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.6 }}>{c.question}</div>
                  </div>
                  <span style={{ fontSize: 18, color: "#334155", marginLeft: 12, flexShrink: 0 }}>›</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (screen === "interview") {
    const cfg = LEVEL_CONFIG[selectedCase.level];
    const steps = STEPS[selectedCase.level];
    const currentStep = steps[currentStepIdx];
    const filledCount = steps.filter(s => (stepAnswers[s.id] || "").trim().length > 0).length;
    const allFilled = filledCount === steps.length;

    return (
      <div style={S.root}>
        <div style={{ maxWidth: 860, margin: "0 auto", padding: "24px 16px 48px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button style={{ ...S.back, marginBottom: 0 }} onClick={() => { setTimerRunning(false); setScreen("select"); }}>← 戻る</button>
              <LevelBadge level={selectedCase.level} />
              <span style={{ fontSize: 11, color: "#475569", textTransform: "uppercase", letterSpacing: "0.08em" }}>{selectedCase.industry}</span>
            </div>
            {cfg.timeLimit && <Timer seconds={timerSecs} limit={cfg.timeLimit} />}
          </div>

          <div style={{ ...S.questionBox, borderColor: cfg.color, marginBottom: 16 }}>
            <div style={{ fontSize: 11, color: cfg.color, fontWeight: 700, letterSpacing: "0.1em", marginBottom: 8 }}>CASE QUESTION</div>
            <div style={{ fontSize: 15, color: "#e2e8f0", lineHeight: 1.8 }}>{selectedCase.question}</div>
            {selectedCase.level === 1 && selectedCase.hints.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <button style={S.hintBtn} onClick={() => setShowHint(!showHint)}>
                  {showHint ? "▼ ヒントを隠す" : "▶ ヒントを見る"}
                </button>
                {showHint && selectedCase.hints.map((h, i) => (
                  <div key={i} style={{ fontSize: 13, color: "#94a3b8", padding: "4px 0" }}>💡 {h}</div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18 }}>
            <span style={{ fontSize: 11, color: "#475569", whiteSpace: "nowrap" }}>PROGRESS</span>
            <div style={{ flex: 1, background: "#1e293b", borderRadius: 4, height: 4, overflow: "hidden" }}>
              <div style={{ width: `${(filledCount / steps.length) * 100}%`, height: "100%", background: cfg.color, transition: "width 0.4s" }} />
            </div>
            <span style={{ fontSize: 12, color: cfg.color, fontWeight: 700, whiteSpace: "nowrap" }}>{filledCount} / {steps.length}</span>
          </div>

          <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
            <StepNav steps={steps} currentIdx={currentStepIdx} answers={stepAnswers} color={cfg.color} onSelect={setCurrentStepIdx} />

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ ...S.card, borderColor: cfg.color, marginBottom: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <div style={{
                    width: 26, height: 26, borderRadius: "50%", background: cfg.color,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 12, fontWeight: 800, color: "#0f172a", flexShrink: 0,
                  }}>{currentStepIdx + 1}</div>
                  <span style={{ fontSize: 15, fontWeight: 700, color: cfg.color }}>{currentStep.label}</span>
                </div>
                <textarea
                  value={stepAnswers[currentStep.id] || ""}
                  onChange={e => setStepAnswers(prev => ({ ...prev, [currentStep.id]: e.target.value }))}
                  placeholder={currentStep.placeholder}
                  style={{ ...S.textarea, minHeight: 190 }}
                  onFocus={e => e.target.style.borderColor = cfg.color}
                  onBlur={e => e.target.style.borderColor = "#1e293b"}
                />
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                  <span style={{ fontSize: 11, color: "#334155" }}>{(stepAnswers[currentStep.id] || "").length} 文字</span>
                  <div style={{ display: "flex", gap: 8 }}>
                    {currentStepIdx > 0 && (
                      <button style={S.navBtn} onClick={() => setCurrentStepIdx(i => i - 1)}>← 前へ</button>
                    )}
                    {currentStepIdx < steps.length - 1 && (
                      <button style={{ ...S.navBtn, borderColor: cfg.color, color: cfg.color }}
                        onClick={() => setCurrentStepIdx(i => i + 1)}>次へ →</button>
                    )}
                  </div>
                </div>
              </div>

              <button
                onClick={submitAnswer}
                disabled={!allFilled || loading}
                style={{
                  ...S.submitBtn, width: "100%",
                  background: allFilled ? cfg.color : "#1e293b",
                  color: allFilled ? "#0f172a" : "#334155",
                  cursor: allFilled && !loading ? "pointer" : "default",
                  opacity: loading ? 0.75 : 1,
                }}
              >
                {loading
                  ? "AIが分析中..."
                  : allFilled
                  ? "全ステップ完了 → AIフィードバックを受ける"
                  : `残り ${steps.length - filledCount} ステップを入力してください`}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (screen === "feedback" && feedback) {
    const cfg = LEVEL_CONFIG[selectedCase.level];
    const evalAxes = selectedCase.evaluationFocus;
    const totalScore = evalAxes.reduce((sum, ax) => sum + (feedback.scores?.[ax] || 0), 0);
    const maxScore = evalAxes.length * 5;
    const steps = STEPS[selectedCase.level];

    return (
      <div style={S.root}>
        <div style={S.inner}>
          <div style={{ display: "flex", gap: 10, marginBottom: 24, flexWrap: "wrap" }}>
            <button style={S.back} onClick={() => setScreen("select")}>← 問題一覧</button>
            <button style={{ ...S.back, borderColor: cfg.color, color: cfg.color }} onClick={() => startInterview(selectedCase)}>
              もう一度挑戦
            </button>
          </div>

          <div style={{ fontSize: 11, color: cfg.color, fontWeight: 700, letterSpacing: "0.1em", marginBottom: 6 }}>FEEDBACK REPORT</div>
          <div style={{ fontSize: 14, color: "#64748b", marginBottom: 20 }}>{selectedCase.title}</div>

          <div style={{ ...S.card, borderColor: cfg.color, textAlign: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 12, color: "#64748b", marginBottom: 4 }}>総合スコア</div>
            <div style={{ fontSize: 52, fontWeight: 900, color: cfg.color, lineHeight: 1 }}>{totalScore}</div>
            <div style={{ fontSize: 16, color: "#475569" }}>/ {maxScore}</div>
          </div>

          <div style={{ ...S.card, marginBottom: 14 }}>
            <div style={S.cardTitle}>評価詳細</div>
            {evalAxes.map(ax => <ScoreBar key={ax} label={ax} value={feedback.scores?.[ax] || 0} color={cfg.color} />)}
          </div>

          <div style={{ ...S.card, marginBottom: 14 }}>
            <div style={S.cardTitle}>👍 良かった点</div>
            {(feedback.good_points || []).map((p, i, arr) => (
              <div key={i} style={{ fontSize: 14, color: "#94a3b8", padding: "8px 0", borderBottom: i < arr.length - 1 ? "1px solid #0f172a" : "none", lineHeight: 1.6 }}>{p}</div>
            ))}
          </div>

          <div style={{ ...S.card, marginBottom: 14 }}>
            <div style={S.cardTitle}>🔧 改善ポイント</div>
            {(feedback.improvement_points || []).map((p, i, arr) => (
              <div key={i} style={{ fontSize: 14, color: "#94a3b8", padding: "8px 0", borderBottom: i < arr.length - 1 ? "1px solid #0f172a" : "none", lineHeight: 1.6 }}>{p}</div>
            ))}
          </div>

          <div style={{ ...S.card, marginBottom: 14 }}>
            <div style={S.cardTitle}>📋 モデル回答の骨子</div>
            {(feedback.model_outline || []).map((p, i, arr) => (
              <div key={i} style={{ display: "flex", gap: 10, padding: "8px 0", borderBottom: i < arr.length - 1 ? "1px solid #0f172a" : "none" }}>
                <span style={{ color: cfg.color, fontWeight: 700, fontSize: 13, minWidth: 22 }}>{i + 1}.</span>
                <span style={{ fontSize: 14, color: "#94a3b8", lineHeight: 1.6 }}>{p}</span>
              </div>
            ))}
          </div>

          <div style={{ ...S.card, borderColor: cfg.color, marginBottom: 14 }}>
            <div style={S.cardTitle}>🎯 次回への一言</div>
            <div style={{ fontSize: 15, color: "#e2e8f0", lineHeight: 1.7, fontStyle: "italic" }}>"{feedback.next_advice}"</div>
          </div>

          {feedback.interview_tip && (
            <div style={{ ...S.card, borderColor: "#f59e0b", background: "rgba(245,158,11,0.06)", marginBottom: 14 }}>
              <div style={{ ...S.cardTitle, color: "#f59e0b" }}>💬 面接本番アドバイス｜結論ファーストで答えるなら</div>
              <div style={{ fontSize: 14, color: "#fcd34d", lineHeight: 1.8 }}>{feedback.interview_tip}</div>
            </div>
          )}

          <details style={{ ...S.card, marginBottom: 28 }}>
            <summary style={{ cursor: "pointer", fontSize: 13, color: "#475569", userSelect: "none" }}>提出した回答をステップ別に確認する</summary>
            <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 14 }}>
              {steps.map((step, i) => (
                <div key={step.id}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <div style={{ width: 20, height: 20, borderRadius: "50%", background: cfg.color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, color: "#0f172a" }}>{i + 1}</div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: cfg.color }}>{step.label}</span>
                  </div>
                  <div style={{ fontSize: 13, color: "#64748b", lineHeight: 1.8, whiteSpace: "pre-wrap", paddingLeft: 28 }}>
                    {stepAnswers[step.id] || "（未入力）"}
                  </div>
                </div>
              ))}
            </div>
          </details>
        </div>
      </div>
    );
  }

  return null;
}

// ============================================================
// STYLES
// ============================================================
const S = {
  root: {
    minHeight: "100vh",
    background: "#080f1a",
    backgroundImage: "radial-gradient(ellipse at 20% 20%, rgba(30,41,59,0.8) 0%, transparent 60%), radial-gradient(ellipse at 80% 80%, rgba(15,23,42,0.9) 0%, transparent 60%)",
    fontFamily: "'Noto Sans JP', 'Hiragino Kaku Gothic ProN', sans-serif",
    color: "#f1f5f9",
    paddingBottom: 60,
  },
  homeWrap:  { maxWidth: 600, margin: "0 auto", padding: "60px 24px 40px", textAlign: "center" },
  homeTag:   { display: "inline-block", fontSize: 11, fontWeight: 700, letterSpacing: "0.2em", color: "#475569", border: "1px solid #1e293b", borderRadius: 20, padding: "4px 14px", marginBottom: 24 },
  homeTitle: { fontSize: "clamp(34px, 8vw, 52px)", fontWeight: 900, lineHeight: 1.2, color: "#f1f5f9", letterSpacing: "-0.02em", marginBottom: 16 },
  homeDesc:  { fontSize: 15, color: "#64748b", lineHeight: 1.8, marginBottom: 40 },
  levelGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))", gap: 14 },
  levelCard: { background: "rgba(255,255,255,0.03)", border: "1px solid", borderRadius: 14, padding: "20px 16px", cursor: "pointer", textAlign: "left", transition: "background 0.2s" },
  inner:     { maxWidth: 720, margin: "0 auto", padding: "28px 20px" },
  back:      { background: "transparent", border: "1px solid #1e293b", borderRadius: 8, padding: "7px 14px", color: "#64748b", fontSize: 13, cursor: "pointer", marginBottom: 20, display: "inline-block", transition: "all 0.15s" },
  caseCard:  { background: "rgba(255,255,255,0.02)", border: "1px solid #1e293b", borderRadius: 12, padding: "16px 18px", cursor: "pointer", textAlign: "left", width: "100%", transition: "border-color 0.2s" },
  questionBox: { background: "rgba(255,255,255,0.03)", border: "1px solid", borderRadius: 12, padding: "18px 20px" },
  hintBtn:   { background: "transparent", border: "none", color: "#475569", fontSize: 13, cursor: "pointer", padding: "4px 0", letterSpacing: "0.03em" },
  textarea:  { width: "100%", background: "rgba(255,255,255,0.03)", border: "1px solid #1e293b", borderRadius: 8, color: "#e2e8f0", fontSize: 14, lineHeight: 1.8, padding: "12px 14px", resize: "vertical", outline: "none", fontFamily: "inherit", transition: "border-color 0.2s", boxSizing: "border-box" },
  navBtn:    { background: "transparent", border: "1px solid #1e293b", borderRadius: 6, padding: "7px 14px", color: "#64748b", fontSize: 13, cursor: "pointer", transition: "all 0.15s" },
  submitBtn: { border: "none", borderRadius: 8, padding: "14px 20px", fontSize: 14, fontWeight: 700, transition: "background 0.2s", letterSpacing: "0.02em", textAlign: "center" },
  card:      { background: "rgba(255,255,255,0.03)", border: "1px solid #1e293b", borderRadius: 12, padding: "16px 18px" },
  cardTitle: { fontSize: 13, fontWeight: 700, color: "#475569", letterSpacing: "0.05em", marginBottom: 12 },
};
