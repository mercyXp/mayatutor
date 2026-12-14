import React, { useContext, createContext } from 'react';
import ReactMarkdown from 'react-markdown';
import { GlossaryTerm } from '../types';
import { findHighlights } from '../lib/highlight';

const HighlightContext = createContext<GlossaryTerm[]>([]);

export function highlightString(text: string, terms: GlossaryTerm[]): React.ReactNode[] {
  const spans = findHighlights(text, terms);
  if (spans.length === 0) return [text];
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  spans.forEach((span, index) => {
    if (span.start > cursor) nodes.push(text.slice(cursor, span.start));
    nodes.push(
      <mark key={`${span.start}-${index}`} title={span.label} className="rounded bg-amber-200/90 px-0.5 text-inherit dark:bg-amber-400/30">
        {text.slice(span.start, span.end)}
      </mark>
    );
    cursor = span.end;
  });
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function highlightChildren(children: React.ReactNode, terms: GlossaryTerm[]): React.ReactNode {
  return React.Children.map(children, (child, index) => {
    if (typeof child === 'string') {
      return <React.Fragment key={index}>{highlightString(child, terms)}</React.Fragment>;
    }
    return child;
  });
}

function HighlightedParagraph({ children }: { children?: React.ReactNode }) {
  const terms = useContext(HighlightContext);
  return <p>{highlightChildren(children, terms)}</p>;
}

function HighlightedListItem({ children }: { children?: React.ReactNode }) {
  const terms = useContext(HighlightContext);
  return <li>{highlightChildren(children, terms)}</li>;
}

function HighlightedHeading({ children }: { children?: React.ReactNode }) {
  const terms = useContext(HighlightContext);
  return <h2>{highlightChildren(children, terms)}</h2>;
}

function HighlightedHeading3({ children }: { children?: React.ReactNode }) {
  const terms = useContext(HighlightContext);
  return <h3>{highlightChildren(children, terms)}</h3>;
}

export function GlossaryMarkdown({ content, terms }: { content: string; terms: GlossaryTerm[] }) {
  return (
    <HighlightContext.Provider value={terms}>
      <ReactMarkdown
        components={{
          p: HighlightedParagraph,
          li: HighlightedListItem,
          h1: HighlightedHeading,
          h2: HighlightedHeading,
          h3: HighlightedHeading3,
        }}
      >
        {content}
      </ReactMarkdown>
    </HighlightContext.Provider>
  );
}

export function GlossaryPlain({ text, terms }: { text: string; terms: GlossaryTerm[] }) {
  return <>{highlightString(text, terms)}</>;
}
