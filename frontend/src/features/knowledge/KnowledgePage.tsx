/**
 * 知识库列表页。
 *
 * 对应 docs/api/系统接口.md §7.1（列表）、§7.3（创建）。
 */
import { useCallback, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";

import { ApiError } from "../../api/errors";
import { createKnowledgeBase, listKnowledgeBases } from "../../api/knowledge";
import { apiClient } from "../../api/session";
import { PageState } from "../../components/PageState";
import { Pagination } from "../../components/Pagination";
import { useLoader } from "../../hooks/useLoader";
import { useAuth } from "../../stores/auth";
import type { Page } from "../../types/api";
import type { KnowledgeBase } from "../../types/knowledge";
import { KNOWLEDGE_COVERS, coverSource, prepareCover } from "./covers";

const PAGE_SIZE = 10;

export function KnowledgePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [keyword, setKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [page, setPage] = useState(1);

  const fetcher = useCallback(
    () =>
      listKnowledgeBases(apiClient, {
        page,
        page_size: PAGE_SIZE,
        q: appliedKeyword === "" ? undefined : appliedKeyword,
        include_cover: true,
      }),
    [page, appliedKeyword],
  );
  const { data, error, loading, reload, beginLoad } = useLoader<Page<KnowledgeBase>>(fetcher, {
    keepData: true,
  });

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cover, setCover] = useState<string>(KNOWLEDGE_COVERS[0].id);
  const [customCover, setCustomCover] = useState<string | null>(null);
  const [preparingCover, setPreparingCover] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);

  function handleSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    beginLoad();
    setPage(1);
    setAppliedKeyword(keyword.trim());
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (newName.trim() === "" || preparingCover) {
      return;
    }

    setSubmitting(true);
    setCreateError(null);
    try {
      await createKnowledgeBase(apiClient, {
        name: newName.trim(),
        description: newDescription.trim() === "" ? undefined : newDescription.trim(),
        cover,
      });
      setNewName("");
      setNewDescription("");
      setCover(KNOWLEDGE_COVERS[0].id);
      setCustomCover(null);
      setCoverError(null);
      setCreating(false);
      setPage(1);
      reload();
    } catch (caught) {
      setCreateError(caught instanceof ApiError ? caught.message : "创建知识库失败，请稍后重试。");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCoverUpload(file: File): Promise<void> {
    setPreparingCover(true);
    setCoverError(null);
    try {
      const image = await prepareCover(file);
      setCustomCover(image);
      setCover(image);
    } catch (caught) {
      setCoverError(caught instanceof Error ? caught.message : "无法读取封面图片。");
    } finally {
      setPreparingCover(false);
    }
  }

  return (
    <div className="stack stack--section">
      <div className="page-head">
        <div>
          <h2 className="page-head__title">知识库</h2>
          <p className="page-head__desc">
            知识库是一组制度文档与版本的集合，用于限定问答的检索范围。
          </p>
        </div>

        <div className="page-head__actions">
          <form className="toolbar" onSubmit={handleSearch}>
            <label className="sr-only" htmlFor="kb-keyword">
              搜索知识库
            </label>
            <input
              id="kb-keyword"
              className="field__input toolbar__input knowledge-search"
              placeholder="按名称或描述搜索"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
            <button type="submit" className="btn btn--ghost btn--sm">
              搜索
            </button>
          </form>

          {isAdmin ? (
            <button
              type="button"
              className="btn"
              disabled={submitting || preparingCover}
              onClick={() => {
                setCreateError(null);
                setCreating((value) => !value);
              }}
            >
              {creating ? "取消" : "新建知识库"}
            </button>
          ) : null}
        </div>
      </div>

      {creating ? (
        <section className="card knowledge-panel">
          <div className="card__header">
            <h3 className="card__title">新建知识库</h3>
          </div>
          <div className="card__body">
            <form className="stack" onSubmit={(event) => void handleCreate(event)}>
              <label className="field">
                <span className="field__label">名称</span>
                <input
                  className="field__input"
                  value={newName}
                  maxLength={80}
                  placeholder="例如：金融监管制度库"
                  onChange={(event) => setNewName(event.target.value)}
                  required
                />
              </label>

              <label className="field">
                <span className="field__label">描述（可选）</span>
                <input
                  className="field__input"
                  value={newDescription}
                  maxLength={500}
                  placeholder="说明该知识库收录哪些制度材料"
                  onChange={(event) => setNewDescription(event.target.value)}
                />
              </label>

              <fieldset className="knowledge-cover-picker" disabled={submitting || preparingCover}>
                <legend className="field__label">知识库封面</legend>
                <div className="knowledge-cover-options">
                  {KNOWLEDGE_COVERS.map((preset) => (
                    <label className="knowledge-cover-option" key={preset.id}>
                      <input
                        type="radio"
                        name="knowledge-cover"
                        className="sr-only"
                        checked={cover === preset.id}
                        onChange={() => setCover(preset.id)}
                      />
                      <img src={preset.src} alt="" />
                      <span>{preset.label}</span>
                    </label>
                  ))}
                  {customCover ? (
                    <label className="knowledge-cover-option">
                      <input
                        type="radio"
                        name="knowledge-cover"
                        className="sr-only"
                        checked={cover === customCover}
                        onChange={() => setCover(customCover)}
                      />
                      <img src={customCover} alt="" />
                      <span>自定义封面</span>
                    </label>
                  ) : null}
                </div>
                <label className="knowledge-cover-upload">
                  <span>{preparingCover ? "正在处理图片…" : "导入图片"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void handleCoverUpload(file);
                    }}
                  />
                </label>
              </fieldset>
              {coverError ? (
                <p className="field__error" role="alert">
                  {coverError}
                </p>
              ) : null}

              {createError ? (
                <p className="field__error" role="alert">
                  {createError}
                </p>
              ) : null}

              <div className="row">
                <button
                  type="submit"
                  className="btn"
                  disabled={submitting || preparingCover || newName.trim() === ""}
                >
                  {submitting ? "创建中…" : "创建"}
                </button>
                <span className="faint">名称需全局唯一，最长 80 字符。</span>
              </div>
            </form>
          </div>
        </section>
      ) : null}

      <section className="stack" aria-labelledby="knowledge-list-title">
        <div className="knowledge-list-heading">
          <h3 id="knowledge-list-title">全部知识库</h3>
          {data ? <span className="faint">共 {data.total} 个</span> : null}
        </div>

        <div className="stack">
          {loading && data === null ? (
            <PageState kind="loading" title="正在加载知识库…" />
          ) : error ? (
            <PageState
              kind="error"
              title="加载知识库失败"
              description={error.message}
              errorCode={error.code}
              actions={
                <button type="button" className="btn btn--ghost" onClick={reload}>
                  重试
                </button>
              }
            />
          ) : data && data.items.length > 0 ? (
            <>
              <ul className="knowledge-grid">
                {data.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      className="card knowledge-card"
                      to={`/knowledge/${item.id}`}
                      aria-labelledby={`knowledge-name-${item.id}`}
                    >
                      <img src={coverSource(item.cover)} alt="" loading="lazy" />
                      <h4 id={`knowledge-name-${item.id}`}>{item.name}</h4>
                    </Link>
                  </li>
                ))}
              </ul>

              <Pagination
                page={data.page}
                pageSize={data.page_size}
                total={data.total}
                hasNext={data.has_next}
                disabled={loading}
                onChange={setPage}
              />
            </>
          ) : (
            <PageState
              title={appliedKeyword === "" ? "还没有知识库" : "没有匹配的知识库"}
              description={
                appliedKeyword === ""
                  ? "新建一个知识库后即可导入制度文档。"
                  : "换一个关键词，或清空搜索条件后重试。"
              }
            />
          )}
        </div>
      </section>
    </div>
  );
}
