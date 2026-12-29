import type { FormField, IgnoredMember, ReportForm } from '@/models/types';
import { detectErrorPage } from '@/parsers/errorPage';
import { queryId } from '@/parsers/html';
import { parseReportForm } from '@/parsers/moderation';

import { actionUrl } from './actionUrl';
import { encodeForm, fetchAnswer, forumAddress, unfinished, type Unfinished } from './auth';
import { fetchPage, isRedirectFailure } from './client';
import { fetchIgnoredMembers } from './index';
import { ignoredMembersUrl } from './urls';

export interface IgnoreChange {
  member: { id: number; name: string };
  /** What the forum's page offers for this member. */
  link: string;
  ignored: boolean;
}

export type IgnoreResult = { kind: 'changed'; members: IgnoredMember[] } | Unfinished;

const FAILED = { kind: 'failed' } as const;

async function change({ member, link, ignored }: IgnoreChange): Promise<IgnoreResult> {
  const url = actionUrl(link, 'ignore');
  if (!url || queryId(url, 'topic') !== member.id) return FAILED;
  const isDone = (members: IgnoredMember[]) => members.some(({ id }) => id === member.id) === ignored;
  try {
    // The link turns ignoring on and off, so following it with a wrong idea of the current state
    // would do the opposite.
    const before = await fetchIgnoredMembers();
    if (isDone(before)) return { kind: 'changed', members: before };
    try {
      await fetchAnswer(url, undefined);
    } catch (error) {
      // Any other failure may have come after the forum made the change; the list tells.
      const result = unfinished(error, ignoredMembersUrl());
      if (result.kind === 'blocked') return result;
    }
    const after = await fetchIgnoredMembers();
    return isDone(after) ? { kind: 'changed', members: after } : FAILED;
  } catch (error) {
    // Never the link itself: the browser check would open it and so follow it.
    return unfinished(error, ignoredMembersUrl());
  }
}

const changing = new Set<number>();

/** Fails while another change for the same member is under way. */
export async function setIgnored(request: IgnoreChange): Promise<IgnoreResult> {
  const { id } = request.member;
  if (changing.has(id)) return FAILED;
  changing.add(id);
  try {
    return await change(request);
  } finally {
    changing.delete(id);
  }
}

export interface Report {
  /** Of the post, which leads to the form. */
  link: string;
  form: ReportForm;
  message: string;
}

export type ReportResult = { kind: 'sent' } | Unfinished;

function reportBody({ hidden, messageField }: ReportForm, message: string): string {
  // Browsers send line breaks this way.
  const text = message.trim().replace(/\r?\n/g, '\r\n');
  const others = hidden.filter(([name]) => name !== messageField);
  return encodeForm([...others, [messageField, text] satisfies FormField]);
}

async function send({ link, form, message }: Report): Promise<ReportResult> {
  const url = forumAddress(form.action);
  if (!url || !/[?&]act=report(?:&|$)/.test(url) || !message.trim()) return FAILED;
  try {
    const answer = await fetchPage(url, undefined, reportBody(form, message));
    // Nobody has seen the answer to a report yet, so only a known refusal counts as one.
    return detectErrorPage(answer) || parseReportForm(answer) ? FAILED : { kind: 'sent' };
  } catch (error) {
    return isRedirectFailure(error) ? { kind: 'sent' } : unfinished(error, link);
  }
}

const reporting = new Set<string>();

/** Reaches real moderators, so it is never repeated here. Fails while the same report is under way. */
export async function sendReport(report: Report): Promise<ReportResult> {
  if (reporting.has(report.link)) return FAILED;
  reporting.add(report.link);
  try {
    return await send(report);
  } finally {
    reporting.delete(report.link);
  }
}
