import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  EyeOff,
  HelpCircle,
  MessageSquare,
  Reply,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { QuestionStatus } from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatDateTime } from '../utils/format';

export function QuestionsApprovalView() {
  const { state, replyToQuestion, moderateQuestion, deleteQuestion } = useStore();
  const { questions = [] } = state;

  const [statusFilter, setStatusFilter] = useState<'all' | QuestionStatus>('all');
  const [search, setSearch] = useState('');
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let hidden = 0;
    for (const q of questions) {
      if (q.status === 'pending') pending += 1;
      else if (q.status === 'approved') approved += 1;
      else hidden += 1;
    }
    return { total: questions.length, pending, approved, hidden };
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...questions]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .filter((item) => {
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (!query) return true;
        return (
          item.productName.toLowerCase().includes(query) ||
          item.author.toLowerCase().includes(query) ||
          item.question.toLowerCase().includes(query) ||
          (item.answer ?? '').toLowerCase().includes(query)
        );
      });
  }, [questions, statusFilter, search]);

  const startReply = (id: string, currentAnswer?: string) => {
    setReplyingId(id);
    setReplyDraft(currentAnswer ?? '');
  };

  const cancelReply = () => {
    setReplyingId(null);
    setReplyDraft('');
  };

  const handleSaveReply = (id: string, approve: boolean) => {
    replyToQuestion(id, replyDraft, { approve });
    setReplyingId(null);
    setReplyDraft('');
  };

  return (
    <div className="space-y-6">
      {/* Header + Stats */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Product Questions &amp; Answers
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Visitor questions stay hidden until approved. Reply, approve, hide, or remove questions before they appear publicly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-mono-num">
            Pending: {counts.pending}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono-num">
            Approved: {counts.approved}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-mono-num">
            Hidden: {counts.hidden}
          </span>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'pending', label: `Pending (${counts.pending})` },
              { id: 'approved', label: `Approved (${counts.approved})` },
              { id: 'hidden', label: `Hidden (${counts.hidden})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#081621] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product, visitor, question, or reply..."
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
          />
        </div>
      </div>

      {/* Questions List */}
      {filteredQuestions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <HelpCircle className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            No {statusFilter === 'all' ? '' : statusFilter} product questions found
          </p>
          <p className="text-xs text-slate-500">
            When visitors ask a question on any product page, it will arrive here for your reply and approval.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredQuestions.map((item) => {
            const isReplying = replyingId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                          item.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.status === 'hidden'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.status === 'approved' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : item.status === 'hidden' ? (
                          <EyeOff className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span className="capitalize">{item.status}</span>
                      </span>

                      <span className="text-xs font-bold text-slate-900">
                        {item.author}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(item.date)}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-[#3749BB]">
                      Product: {item.productName}
                    </p>

                    <div className="bg-slate-50 border border-slate-100 rounded-lg p-3 space-y-2">
                      <div className="flex items-start gap-2">
                        <MessageSquare className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        <p className="text-sm text-slate-800 leading-relaxed">
                          {item.question}
                        </p>
                      </div>

                      {item.answer && !isReplying && (
                        <div className="pl-3 border-l-2 border-[#3749BB] bg-blue-50/70 rounded-r-lg p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-[#3749BB]">
                              Admin Reply
                            </span>
                            {item.answeredAt && (
                              <span className="text-slate-400">
                                {formatDateTime(item.answeredAt)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line">
                            {item.answer}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Moderation & Reply Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        isReplying ? cancelReply() : startReply(item.id, item.answer)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#3749BB] hover:bg-[#2d3d9e] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Reply className="w-3.5 h-3.5" />
                      <span>{item.answer ? 'Edit Reply' : 'Reply'}</span>
                    </button>

                    {item.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => moderateQuestion(item.id, 'approved')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                    )}

                    {item.status !== 'hidden' && (
                      <button
                        type="button"
                        onClick={() => moderateQuestion(item.id, 'hidden')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide</span>
                      </button>
                    )}

                    {isConfirmingDelete ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            deleteQuestion(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Confirm</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex items-center gap-1 px-2 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-300 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Reply Composer */}
                {isReplying && (
                  <div className="pt-2 border-t border-slate-100 space-y-2.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Official Answer (shown publicly when question is approved)
                    </label>
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Write a clear, helpful answer for customers..."
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelReply}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveReply(item.id, false)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#3749BB] text-[#3749BB] hover:bg-blue-50 text-xs font-semibold cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{replyDraft.trim() ? 'Save Reply' : 'Clear Reply'}</span>
                      </button>
                      {item.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleSaveReply(item.id, true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Save &amp; Approve</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
