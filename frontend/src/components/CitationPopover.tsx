/**
 * 条文来源小卡片。
 *
 * 由 AnswerText 在角标旁渲染。只展示契约 §6 中 citations 提供的字段，
 * 不臆造后端没有返回的信息。
 */
import { useLayoutEffect, useRef } from "react";
import type { Citation } from "../types/qa";

/** 分块 ID 在真实索引里是 32 位摘要，卡片里只显示前 8 位，完整值放在 title。 */
const CHUNK_ID_VISIBLE_LENGTH = 16;
const VIEWPORT_INSET = 12;
const ANCHOR_GAP = 6;
const MAX_WIDTH = 320;

function MetaItem({ children, title }: { children: string; title?: string }) {
  return (
    <span className="cite-pop__meta-item" title={title}>
      {children}
    </span>
  );
}

function formatChunkId(chunkId: string): string {
  return chunkId.length > CHUNK_ID_VISIBLE_LENGTH ? `${chunkId.slice(0, 8)}…` : chunkId;
}

interface CitationPopoverProps {
  citation: Citation;
  anchor: HTMLButtonElement;
  onClose: () => void;
  onMouseEnter: () => void;
  onFocus: () => void;
  onBlur: () => void;
  /**
   * 触屏下的跳转入口。桌面端点击角标即可跳转，不需要这个按钮，
   * 因此由调用方决定是否传入。
   */
  onOpenDocument?: (() => void) | undefined;
}

export function CitationPopover({
  citation,
  anchor,
  onClose,
  onMouseEnter,
  onFocus,
  onBlur,
  onOpenDocument,
}: CitationPopoverProps) {
  const panelRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const wrapper = panel?.parentElement;
    if (panel == null || wrapper == null) {
      return;
    }

    const positionPanel = (): void => {
      const anchorBox = anchor.getBoundingClientRect();
      const parentBox = wrapper.getBoundingClientRect();
      const viewport = window.visualViewport;
      const leftEdge = viewport?.offsetLeft ?? 0;
      const topEdge = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? (document.documentElement.clientWidth || window.innerWidth);
      const height = viewport?.height ?? window.innerHeight;
      const rightEdge = leftEdge + width;
      const bottomEdge = topEdge + height;
      panel.style.maxWidth = `${Math.max(0, Math.min(MAX_WIDTH, width - 2 * VIEWPORT_INSET))}px`;

      const below = bottomEdge - VIEWPORT_INSET - anchorBox.bottom - ANCHOR_GAP;
      const above = anchorBox.top - ANCHOR_GAP - topEdge - VIEWPORT_INSET;
      const naturalHeight = panel.scrollHeight + panel.offsetHeight - panel.clientHeight;
      const openAbove = naturalHeight > below && above > below;
      panel.style.maxHeight = `${Math.max(0, openAbove ? above : below)}px`;

      const panelWidth = panel.offsetWidth;
      const left = Math.max(
        leftEdge + VIEWPORT_INSET,
        Math.min(anchorBox.left, rightEdge - VIEWPORT_INSET - panelWidth),
      );
      const top = openAbove
        ? anchorBox.top - ANCHOR_GAP - panel.offsetHeight
        : anchorBox.bottom + ANCHOR_GAP;
      panel.style.left = `${left - parentBox.left}px`;
      panel.style.top = `${top - parentBox.top}px`;
      panel.style.visibility =
        anchorBox.bottom < topEdge || anchorBox.top > bottomEdge ? "hidden" : "visible";
    };

    positionPanel();
    window.addEventListener("resize", positionPanel);
    window.addEventListener("scroll", positionPanel, true);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", positionPanel);
    viewport?.addEventListener("scroll", positionPanel);
    return () => {
      window.removeEventListener("resize", positionPanel);
      window.removeEventListener("scroll", positionPanel, true);
      viewport?.removeEventListener("resize", positionPanel);
      viewport?.removeEventListener("scroll", positionPanel);
    };
  }, [anchor]);

  return (
    <span
      className="cite-pop"
      ref={panelRef}
      onMouseEnter={onMouseEnter}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      <span className="cite-pop__head">
        <span className="cite-pop__label">[{citation.label}]</span>
        <span className="cite-pop__title">{citation.title}</span>
        <button
          type="button"
          className="cite-pop__close"
          onClick={onClose}
          aria-label="关闭来源卡片"
        >
          ×
        </button>
      </span>

      <span className="cite-pop__meta">
        {citation.article_number ? (
          <span className="cite-pop__meta-item cite-pop__article">{citation.article_number}</span>
        ) : null}
        {citation.page_number === null ? null : (
          <MetaItem>{`第 ${String(citation.page_number)} 页`}</MetaItem>
        )}
        <MetaItem title={citation.chunk_id}>{`分块 ${formatChunkId(citation.chunk_id)}`}</MetaItem>
      </span>

      {citation.excerpt ? <span className="cite-pop__quote">{citation.excerpt}</span> : null}

      <span className="cite-pop__foot">
        {onOpenDocument ? (
          <button type="button" className="cite-pop__open" onClick={onOpenDocument}>
            在原文中定位
          </button>
        ) : null}
        {citation.source_url ? (
          <a href={citation.source_url} target="_blank" rel="noreferrer noopener">
            查看原文
          </a>
        ) : (
          <span className="faint">该分块暂无公开来源链接</span>
        )}
      </span>
    </span>
  );
}
