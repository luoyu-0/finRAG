/**
 * 制度问答页。
 *
 * 对应 docs/api/系统接口.md §6。页面覆盖三种状态：空闲、检索中、失败（可重试），
 * 结果区域展示回答正文、证据支持度与条文来源。
 */
import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";

import { ApiError } from "../../api/errors";
import { MOCK_ENABLED } from "../../api/mode";
import { askQuestion } from "../../api/qa";
import { apiClient } from "../../api/session";
import { AnswerText, hasCitationMarkers } from "../../components/AnswerText";
import { CitationList } from "../../components/CitationList";
import { EvidenceMeter } from "../../components/EvidenceMeter";
import { MarkdownText } from "../../components/MarkdownText";
import { PageState } from "../../components/PageState";
import type { QuestionResponse } from "../../types/qa";

const MAX_LENGTH = 500;
const REQUEST_TIMEOUT_MS = 60_000;

// 示例问题都取自当前知识库中可直接作答的条文，避免点了示例却得到「依据不足」。
// 候选题在真实接口上每题问两遍，只保留两次都能答的（支付许可证续展、存款保险投保范围
// 曾出现拒答，未采用）。
const EXAMPLES = [
  "反洗钱措施应当如何兼顾风险与正常金融服务？",
  "全国反洗钱监督管理工作由哪个部门负责？",
  "残缺污损人民币的兑换标准是什么？",
  ...(MOCK_ENABLED ? ["演示：无证据时如何回应？"] : []),
];

type Phase = "idle" | "loading" | "success" | "error";

function AnswerPanel({ result }: { result: QuestionResponse }) {
  const hasEvidence = result.evidence_support.level !== "none";
  // 后端在正文内嵌 [S1] 时用行内角标；未内嵌则回退为底部来源列表（契约 §6）。
  const inlineCitations = hasEvidence && hasCitationMarkers(result.answer);

  return (
    <div className="stack">
      <div className="stack stack--tight">
        <EvidenceMeter evidence={result.evidence_support} />
        <p className="faint">{result.evidence_support.explanation}</p>
      </div>

      {result.warnings.length > 0 ? (
        <output className="stack stack--tight qa__warnings">
          {result.warnings.map((warning) => (
            <span key={warning}>· {warning}</span>
          ))}
        </output>
      ) : null}

      {hasEvidence ? (
        inlineCitations ? (
          <AnswerText text={result.answer} citations={result.citations} />
        ) : (
          <MarkdownText className="qa__answer-body" text={result.answer} />
        )
      ) : (
        <MarkdownText className="qa__no-evidence" text={result.answer} />
      )}

      {inlineCitations ? (
        <p className="qa__cite-hint">
          正文中的角标可查看条文来源，共 {result.citations.length} 条。
        </p>
      ) : (
        <section className="qa__section">
          <h3 className="qa__section-title">条文来源（{result.citations.length}）</h3>
          <CitationList citations={result.citations} />
        </section>
      )}
    </div>
  );
}

export function QaPage() {
  const [question, setQuestion] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<QuestionResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [partialAnswer, setPartialAnswer] = useState("");
  const activeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => activeRequest.current?.abort(), []);

  const overLimit = question.length > MAX_LENGTH;
  const busy = phase === "loading";
  const canSubmit = !busy && question.trim() !== "" && !overLimit;

  async function submit(text: string): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > MAX_LENGTH) {
      return;
    }

    setPhase("loading");
    setError(null);
    setResult(null);
    setPartialAnswer("");

    const controller = new AbortController();
    activeRequest.current = controller;
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await askQuestion(
        apiClient,
        { question: trimmed },
        controller.signal,
        (delta) => setPartialAnswer((previous) => previous + delta),
      );
      setResult(response);
      setPhase("success");
    } catch (caught) {
      setPartialAnswer("");
      setError(
        caught instanceof ApiError
          ? caught
          : new ApiError(0, "UNKNOWN_ERROR", "请求失败，请稍后重试。"),
      );
      setPhase("error");
    } finally {
      clearTimeout(timeout);
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (canSubmit) {
      void submit(question);
    }
  }

  function handleQuestionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    ) {
      return;
    }
    event.preventDefault();
    if (!event.repeat && canSubmit) {
      event.currentTarget.form?.requestSubmit();
    }
  }

  function applyExample(example: string): void {
    setQuestion(example);
    void submit(example);
  }

  return (
    <div className="stack stack--section qa-page">
      <section className="qa-card">
        <div className="card">
          <div className="card__header">
            <h2 className="card__title">提问</h2>
            <span className="faint">回答将附带条文来源与证据支持度</span>
          </div>

          <div className="card__body">
            <div className="stack">
              <div className="stack stack--tight">
                <span className="faint">试一试：</span>
                <ul className="qa__examples">
                  {EXAMPLES.map((example) => (
                    <li key={example}>
                      <button
                        type="button"
                        className="qa__example"
                        disabled={busy}
                        onClick={() => applyExample(example)}
                      >
                        {example}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <form className="qa__form" onSubmit={handleSubmit}>
                <label className="sr-only" htmlFor="qa-question">
                  问题
                </label>
                <textarea
                  id="qa-question"
                  className="qa__textarea"
                  value={question}
                  maxLength={MAX_LENGTH + 200}
                  placeholder="例如：反洗钱措施应当如何兼顾风险与正常金融服务？"
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={handleQuestionKeyDown}
                />

                <div className="qa__meta">
                  <span className={overLimit ? "qa__counter qa__counter--over" : "qa__counter"}>
                    {question.length} / {MAX_LENGTH}
                  </span>
                  <button type="submit" className="btn" disabled={!canSubmit}>
                    {busy ? (partialAnswer ? "生成中…" : "检索中…") : "提问"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>

      <section className="qa-card">
        <div className="card">
          <div className="card__header">
            <h2 className="card__title">回答</h2>
            {result ? <span className="faint">共 {result.citations.length} 条引用</span> : null}
          </div>

          <div className="card__body">
            {phase === "idle" ? (
              <PageState
                title="还没有提问"
                description="输入问题后，系统会在有效期内的制度中检索证据，并给出带条文引用的回答。"
              />
            ) : null}

            {phase === "loading" && !partialAnswer ? (
              <PageState
                kind="loading"
                title="正在检索制度条文…"
                description="正在准备回答，正文将逐步显示。"
              />
            ) : null}

            {phase === "loading" && partialAnswer ? (
              <div className="stack" aria-busy="true">
                <span className="faint">生成中，引用将在完成后校验。</span>
                <MarkdownText className="qa__answer-body" text={partialAnswer} />
              </div>
            ) : null}

            {phase === "error" && error ? (
              <PageState
                kind="error"
                title="提问失败"
                description={error.message}
                errorCode={error.code}
                actions={
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => void submit(question)}
                  >
                    重试
                  </button>
                }
              />
            ) : null}

            {phase === "success" && result ? <AnswerPanel result={result} /> : null}
          </div>
        </div>
      </section>
    </div>
  );
}
